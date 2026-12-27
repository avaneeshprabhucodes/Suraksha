package expo.modules.suraksha

import android.annotation.SuppressLint
import android.app.*
import android.content.*
import android.hardware.*
import android.location.LocationListener
import android.location.LocationManager
import android.net.ConnectivityManager
import android.net.Network
import android.os.*
import kotlin.math.sqrt

class SosService : Service(), SensorEventListener {
  private val main = Handler(Looper.getMainLooper())
  private val shakes = ArrayDeque<Long>()
  private val presses = ArrayDeque<Long>()
  private var quietUntil = 0L
  private var locating = false
  private var cfg = org.json.JSONObject()
  private val onLocation = LocationListener { Core.ping(this, it) }
  private val onVisit = LocationListener { Core.visit(this, it) }
  private val onNetwork = object : ConnectivityManager.NetworkCallback() {
    override fun onAvailable(network: Network) { Core.flush(this@SosService, true) }
  }
  private val onScreen = object : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
      if (cfg.optBoolean("power") && burst(presses, 4, 3000)) trigger()
    }
  }
  private val fire = Runnable { Core.sos(this); locate(); show("Alert sent", false) }
  private val tick = object : Runnable {
    override fun run() {
      Core.flush(this@SosService)
      if (!Core.active(this@SosService)) stopLocating() else locate()
      main.postDelayed(this, 5000)
    }
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    getSystemService(NotificationManager::class.java)
      .createNotificationChannel(NotificationChannel("sos", "SOS protection", NotificationManager.IMPORTANCE_LOW))
    show("Protection is on", false)
    cfg = Core.config(this)
    val sm = getSystemService(SensorManager::class.java)
    sm.registerListener(this, sm.getDefaultSensor(Sensor.TYPE_ACCELEROMETER), SensorManager.SENSOR_DELAY_GAME)
    registerReceiver(onScreen, IntentFilter(Intent.ACTION_SCREEN_ON).apply { addAction(Intent.ACTION_SCREEN_OFF) })
    getSystemService(ConnectivityManager::class.java).registerDefaultNetworkCallback(onNetwork)
    main.post(tick)
    for (p in listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER))
      runCatching { getSystemService(LocationManager::class.java).requestLocationUpdates(p, 60000L, 0f, onVisit, Looper.getMainLooper()) }
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    cfg = Core.config(this)
    when (intent?.action) {
      "sos" -> { main.removeCallbacks(fire); fire.run() }
      "cancel" -> { main.removeCallbacks(fire); show("Protection is on", false) }
    }
    return START_STICKY
  }

  private fun burst(q: ArrayDeque<Long>, n: Int, window: Long): Boolean {
    val now = SystemClock.elapsedRealtime()
    q.addLast(now)
    while (now - q.first() > window) q.removeFirst()
    if (q.size < n) return false
    q.clear()
    return true
  }
  override fun onSensorChanged(e: SensorEvent) {
    val (x, y, z) = e.values
    val now = SystemClock.elapsedRealtime()
    if (!cfg.optBoolean("shake") || now < quietUntil) return
    if (sqrt(x * x + y * y + z * z) / 9.81f < cfg.optDouble("g", 2.3)) return
    // readings closer than 150 ms belong to the same swing
    if (shakes.isNotEmpty() && now - shakes.last() < 150) return
    if (burst(shakes, 3, 1500)) { quietUntil = now + 15000; trigger() }
  }
  override fun onAccuracyChanged(s: Sensor?, a: Int) {}

  /** Silent: send at once, show nothing new. Otherwise allow 5 s to cancel. */
  private fun trigger() {
    if (cfg.optBoolean("silent")) { Core.sos(this); locate(); return }
    getSystemService(Vibrator::class.java).vibrate(VibrationEffect.createOneShot(600, VibrationEffect.DEFAULT_AMPLITUDE))
    show("SOS in 5 seconds", true)
    main.removeCallbacks(fire)
    main.postDelayed(fire, 5000)
  }

  @SuppressLint("MissingPermission")
  private fun locate() {
    if (locating) return
    val lm = getSystemService(LocationManager::class.java)
    for (p in listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER))
      runCatching { lm.requestLocationUpdates(p, 8000L, 0f, onLocation, Looper.getMainLooper()); locating = true }
  }
  private fun stopLocating() {
    if (locating) getSystemService(LocationManager::class.java).removeUpdates(onLocation)
    locating = false
  }

  private fun show(text: String, counting: Boolean) {
    fun action(name: String, label: String) = Notification.Action.Builder(null, label,
      PendingIntent.getForegroundService(this, name.hashCode(), Intent(this, SosService::class.java).setAction(name), PendingIntent.FLAG_IMMUTABLE)).build()
    startForeground(1, Notification.Builder(this, "sos")
      .setSmallIcon(android.R.drawable.ic_dialog_alert).setContentTitle("Suraksha").setContentText(text)
      .setOngoing(true).setVisibility(Notification.VISIBILITY_PUBLIC) // usable from the lock screen
      .addAction(if (counting) action("cancel", "Cancel") else action("sos", "SOS")).build())
  }

  override fun onDestroy() {
    main.removeCallbacksAndMessages(null)
    stopLocating()
    getSystemService(LocationManager::class.java).removeUpdates(onVisit)
    getSystemService(SensorManager::class.java).unregisterListener(this)
    unregisterReceiver(onScreen)
    getSystemService(ConnectivityManager::class.java).unregisterNetworkCallback(onNetwork)
    super.onDestroy()
  }
}
