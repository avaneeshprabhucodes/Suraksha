package expo.modules.suraksha

import android.annotation.SuppressLint
import android.app.PendingIntent
import android.content.*
import android.location.Location
import android.location.LocationManager
import android.net.Uri
import android.os.BatteryManager
import android.telephony.SmsManager
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

/** All alert state. Everything is encrypted on disk and survives restarts. */
object Core {
  val io = Executors.newSingleThreadScheduledExecutor()

  fun prefs(c: Context): SharedPreferences = EncryptedSharedPreferences.create(
    c, "suraksha.secure", MasterKey.Builder(c).setKeyScheme(MasterKey.KeyScheme.AES256_GCM).build(),
    EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
    EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM)
  fun config(c: Context) = JSONObject(prefs(c).getString("config", "{}")!!)
  private fun queue(c: Context) = JSONArray(prefs(c).getString("queue", "[]")!!)
  private fun save(c: Context, key: String, value: Any) = prefs(c).edit().putString(key, value.toString()).commit()
  fun active(c: Context) = prefs(c).getBoolean("active", false)

  fun status(c: Context, to: String, state: String) = synchronized(this) {
    save(c, "status", JSONObject(prefs(c).getString("status", "{}")!!).put(to, state))
  }

  @SuppressLint("MissingPermission")
  fun lastFix(c: Context): Location? {
    val lm = c.getSystemService(Context.LOCATION_SERVICE) as LocationManager
    return lm.getProviders(true).mapNotNull { runCatching { lm.getLastKnownLocation(it) }.getOrNull() }.maxByOrNull { it.time }
  }
  private fun battery(c: Context) = (c.getSystemService(Context.BATTERY_SERVICE) as BatteryManager).getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)

  private fun post(c: Context, path: String, body: JSONObject): JSONObject? {
    val cfg = config(c)
    if (cfg.optString("url").isEmpty() || cfg.optString("token").isEmpty()) return null
    return runCatching {
      val h = URL(cfg.getString("url") + path).openConnection() as HttpURLConnection
      h.requestMethod = "POST"; h.connectTimeout = 2500; h.readTimeout = 8000; h.doOutput = true
      h.setRequestProperty("Content-Type", "application/json")
      h.setRequestProperty("Authorization", "Bearer " + cfg.getString("token"))
      h.outputStream.use { it.write(body.toString().toByteArray()) }
      if (h.responseCode !in 200..299) return null
      h.inputStream.bufferedReader().readText().let { if (it.startsWith("{")) JSONObject(it) else JSONObject() }
    }.getOrNull()
  }

  private fun sms(c: Context, to: String, text: String) {
    fun report(kind: String) = PendingIntent.getBroadcast(c, (to + kind).hashCode(),
      Intent(c, SmsStatus::class.java).setAction(kind).setData(Uri.parse("sms:$to")),
      PendingIntent.FLAG_MUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    status(c, to, "queued")
    runCatching {
      @Suppress("DEPRECATION") val m = SmsManager.getDefault()
      val parts = m.divideMessage(text)
      m.sendMultipartTextMessage(to, null, parts,
        ArrayList(parts.map { report("sent") }), ArrayList(parts.map { report("delivered") }))
    }.onFailure { status(c, to, "failed") }
  }
  private fun textContacts(c: Context, text: String) {
    val list = config(c).optJSONArray("contacts") ?: return
    for (i in 0 until list.length()) sms(c, list.getString(i), text)
  }

  private fun point(c: Context, l: Location?) = JSONObject().put("battery", battery(c)).also {
    if (l != null) it.put("lat", l.latitude).put("lon", l.longitude)
  }

  /** Server first; if it can't be reached, text from the phone and queue the server alert. */
  fun sos(c: Context) = io.execute {
    val cfg = config(c)
    val fix = lastFix(c)
    val who = cfg.optString("name").ifEmpty { "Your contact" }
    val where = if (fix != null) " https://maps.google.com/?q=${fix.latitude},${fix.longitude}" else " Location unknown."
    if (cfg.optBoolean("testMode")) {
      cfg.optString("self").takeIf { it.isNotEmpty() }?.let { sms(c, it, "TEST SOS from Suraksha.$where") }
      return@execute
    }
    if (active(c)) return@execute
    prefs(c).edit().putBoolean("active", true).remove("id").putString("status", "{}").commit()
    val body = point(c, fix).put("silent", cfg.optBoolean("silent"))
    val reply = post(c, "/alerts", body)
    if (reply != null) {
      save(c, "id", reply.getInt("id"))
      status(c, "server", "sent")
      // notified == 0 means the server reached nobody, so the phone texts instead
      if (reply.optInt("notified", -1) == 0) textContacts(c, "SOS: $who needs help. ${reply.optString("url")}$where")
    } else {
      textContacts(c, "SOS: $who needs help.$where")
      enqueue(c, "/alerts", body.put("sms_sent", true))
      status(c, "server", "queued")
    }
  }

  fun ping(c: Context, l: Location) = io.execute {
    if (!active(c)) return@execute
    val id = prefs(c).getString("id", null)
    val body = point(c, l)
    if (id == null || post(c, "/alerts/$id/ping", body) == null) enqueue(c, "ping", body)
  }

  /** Ordinary location, so the server can raise arrival and departure alerts. */
  fun visit(c: Context, l: Location) = io.execute { post(c, "/location", point(c, l)); Unit }

  private fun enqueue(c: Context, path: String, body: JSONObject) {
    val q = queue(c).put(JSONObject().put("path", path).put("body", body))
    while (q.length() > 200) q.remove(1) // keep the alert itself, drop the oldest pings
    save(c, "queue", q)
  }

  private var wait = 5L
  private var due = 0L
  fun flush(c: Context, now: Boolean = false) = io.execute {
    if (!now && System.currentTimeMillis() < due) return@execute
    val q = queue(c)
    while (q.length() > 0) {
      val item = q.getJSONObject(0)
      var path = item.getString("path")
      val id = prefs(c).getString("id", null)
      if (path == "ping") { if (id == null) break; path = "/alerts/$id/ping" }
      if (path == "end") { if (id == null) break; path = "/alerts/$id/end" }
      val reply = post(c, path, item.getJSONObject("body")) ?: break
      if (path == "/alerts") { save(c, "id", reply.getInt("id")); status(c, "server", "sent") }
      if (path.endsWith("/end")) prefs(c).edit().remove("id").commit()
      q.remove(0); save(c, "queue", q)
    }
    wait = if (q.length() == 0) 5L else minOf(wait * 2, 300L) // exponential backoff
    due = System.currentTimeMillis() + wait * 1000
  }

  /** The PIN is checked on screen before this is called. */
  fun safe(c: Context, pin: String) = io.execute {
    if (!active(c)) return@execute
    prefs(c).edit().putBoolean("active", false).commit()
    save(c, "queue", JSONArray())
    val id = prefs(c).getString("id", null)
    val body = JSONObject().put("pin", pin)
    if (id != null && post(c, "/alerts/$id/end", body) != null) { prefs(c).edit().remove("id").commit(); return@execute }
    textContacts(c, "${config(c).optString("name").ifEmpty { "Your contact" }} is safe. Alert cancelled.")
    if (id != null) enqueue(c, "end", body)
  }
}
