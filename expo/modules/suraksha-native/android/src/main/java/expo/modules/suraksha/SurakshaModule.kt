package expo.modules.suraksha

import android.content.Intent
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class SurakshaModule : Module() {
  private val context get() = requireNotNull(appContext.reactContext)
  override fun definition() = ModuleDefinition {
    Name("SurakshaNative")
    Function("configure") { json: String -> Core.prefs(context).edit().putString("config", json).commit() }
    Function("protect") { on: Boolean ->
      val i = Intent(context, SosService::class.java)
      if (on) context.startForegroundService(i) else context.stopService(i)
    }
    Function("sos") { context.startForegroundService(Intent(context, SosService::class.java).setAction("sos")) }
    Function("safe") { pin: String -> Core.safe(context, pin); Unit }
    Function("status") { Core.prefs(context).getString("status", "{}") }
  }
}
