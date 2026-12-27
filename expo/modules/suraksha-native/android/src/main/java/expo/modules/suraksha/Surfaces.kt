package expo.modules.suraksha

import android.app.Activity
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.*
import android.service.quicksettings.TileService
import android.widget.RemoteViews

private fun sosIntent(c: Context) = Intent(c, SosService::class.java).setAction("sos")

class SosWidget : AppWidgetProvider() {
  override fun onUpdate(c: Context, m: AppWidgetManager, ids: IntArray) {
    val view = RemoteViews(c.packageName, R.layout.sos_widget)
    view.setOnClickPendingIntent(R.id.sos, PendingIntent.getForegroundService(c, 2, sosIntent(c), PendingIntent.FLAG_IMMUTABLE))
    m.updateAppWidget(ids, view)
  }
}
class SosTile : TileService() {
  override fun onClick() { startForegroundService(sosIntent(this)) }
}
class SmsStatus : BroadcastReceiver() {
  override fun onReceive(c: Context, i: Intent) {
    val to = i.data?.schemeSpecificPart ?: return
    Core.status(c, to, if (resultCode == Activity.RESULT_OK) i.action!! else "failed")
  }
}
