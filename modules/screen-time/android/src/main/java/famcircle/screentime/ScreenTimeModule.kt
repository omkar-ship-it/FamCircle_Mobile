package famcircle.screentime

import android.app.AppOpsManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.util.Base64
import java.io.ByteArrayOutputStream
import android.net.Uri
import android.os.Build
import android.os.Process
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.Calendar

/**
 * Android screen time from the phone's own usage records (Settings → Usage access).
 * For each day: minutes per app, per category, pickups, the longest stretch with
 * the screen on, and minutes between 11 pm and 5 am. Nothing else is read.
 */
class ScreenTimeModule : Module() {
  private val ctx: Context get() = appContext.reactContext ?: throw IllegalStateException("No context")

  override fun definition() = ModuleDefinition {
    Name("FcScreenTime")

    AsyncFunction("status") {
      if (hasAccess()) "on" else "off"
    }

    /** Opens Settings → Usage access (straight to FamCircle where the phone allows it). */
    AsyncFunction("openSettings") {
      val pkg = ctx.packageName
      val withPkg = Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).setData(Uri.parse("package:$pkg")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      try {
        ctx.startActivity(withPkg)
      } catch (e: Exception) {
        ctx.startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      }
      true
    }

    /** Each app's launcher icon as a 96×96 PNG (base64), so the family sees the real icon. */
    AsyncFunction("appIcons") { pkgs: List<String> ->
      val pm = ctx.packageManager
      pkgs.take(30).mapNotNull { pkg ->
        try {
          val d = pm.getApplicationIcon(pkg)
          val bmp = Bitmap.createBitmap(96, 96, Bitmap.Config.ARGB_8888)
          d.setBounds(0, 0, 96, 96)
          d.draw(Canvas(bmp))
          val out = ByteArrayOutputStream()
          bmp.compress(Bitmap.CompressFormat.PNG, 100, out)
          pkg to Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
        } catch (e: Exception) {
          null
        }
      }.toMap()
    }

    /** The last `count` days, today first. */
    AsyncFunction("readDays") { count: Int ->
      if (!hasAccess()) return@AsyncFunction emptyList<Map<String, Any?>>()
      (0 until count.coerceIn(1, 8)).map { readDay(it) }
    }
  }

  private fun hasAccess(): Boolean {
    val ops = ctx.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
    val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx.packageName)
    } else {
      @Suppress("DEPRECATION")
      ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx.packageName)
    }
    return mode == AppOpsManager.MODE_ALLOWED
  }

  private fun midnight(daysAgo: Int): Long {
    val c = Calendar.getInstance()
    c.add(Calendar.DAY_OF_YEAR, -daysAgo)
    c.set(Calendar.HOUR_OF_DAY, 0); c.set(Calendar.MINUTE, 0); c.set(Calendar.SECOND, 0); c.set(Calendar.MILLISECOND, 0)
    return c.timeInMillis
  }

  /** Launchers and the system UI aren't "using an app". */
  private val ignored: Set<String> by lazy {
    val home = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
    val launchers = ctx.packageManager.queryIntentActivities(home, 0).map { it.activityInfo.packageName }
    (launchers + listOf("com.android.systemui", "android", "com.google.android.permissioncontroller", "com.android.settings.intelligence")).toSet()
  }

  private fun readDay(daysAgo: Int): Map<String, Any?> {
    val start = midnight(daysAgo)
    val end = minOf(midnight(daysAgo - 1), System.currentTimeMillis())
    val usm = ctx.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
    // Look back an hour so an app already open at midnight is counted from midnight.
    val events = usm.queryEvents(start - 3_600_000L, end)
    // Only one app is on screen at a time (as Digital Wellbeing counts it).
    // Some phones (OnePlus, Oppo…) skip an app's "paused" event; without this, that
    // app kept counting behind every other app until the screen went off.
    val open = HashMap<String, Long>()
    val screens = HashMap<String, MutableSet<String>>() // an app's screens now showing
    val perApp = HashMap<String, Long>()
    var late = 0L
    var pickups = 0
    var screenOnAt: Long? = null
    var longest = 0L
    val lateStart = start + 5 * 3_600_000L // 5 am
    val lateEnd = start + 23 * 3_600_000L // 11 pm

    fun add(pkg: String, from: Long, to: Long) {
      val a = maxOf(from, start); val b = minOf(to, end)
      if (b <= a || pkg in ignored) return
      perApp[pkg] = (perApp[pkg] ?: 0L) + (b - a)
      // Before 5 am and after 11 pm.
      late += maxOf(0L, minOf(b, lateStart) - a) + maxOf(0L, b - maxOf(a, lateEnd))
    }
    fun closeAll(at: Long) {
      for ((pkg, from) in open) add(pkg, from, at)
      open.clear()
      screens.clear()
    }
    fun close(pkg: String, at: Long) {
      open.remove(pkg)?.let { add(pkg, it, at) }
      screens.remove(pkg)
    }

    val e = UsageEvents.Event()
    while (events.hasNextEvent()) {
      events.getNextEvent(e)
      val t = e.timeStamp
      when (e.eventType) {
        UsageEvents.Event.ACTIVITY_RESUMED -> {
          val pkg = e.packageName
          for (other in open.keys.filter { it != pkg }) close(other, t)
          screens.getOrPut(pkg) { mutableSetOf() }.add(e.className ?: "")
          if (!open.containsKey(pkg)) open[pkg] = t
        }
        UsageEvents.Event.ACTIVITY_PAUSED, UsageEvents.Event.ACTIVITY_STOPPED -> {
          val pkg = e.packageName
          val left = screens[pkg]
          left?.remove(e.className ?: "")
          // Still showing another of its own screens: keep counting.
          if (left.isNullOrEmpty()) close(pkg, t)
        }
        UsageEvents.Event.SCREEN_INTERACTIVE -> screenOnAt = t
        UsageEvents.Event.SCREEN_NON_INTERACTIVE -> {
          closeAll(t)
          screenOnAt?.let { on -> if (on >= start) longest = maxOf(longest, minOf(t, end) - on) }
          screenOnAt = null
        }
        UsageEvents.Event.KEYGUARD_HIDDEN -> if (t >= start) pickups++
        UsageEvents.Event.DEVICE_SHUTDOWN -> { closeAll(t); screenOnAt = null }
      }
    }
    closeAll(end)
    screenOnAt?.let { on -> longest = maxOf(longest, end - maxOf(on, start)) }

    val pm = ctx.packageManager
    val apps = perApp.entries.filter { it.value >= 60_000L }.sortedByDescending { it.value }.map { (pkg, ms) ->
      val info = try { pm.getApplicationInfo(pkg, 0) } catch (e: PackageManager.NameNotFoundException) { null }
      val label = info?.let { pm.getApplicationLabel(it).toString() } ?: pkg.substringAfterLast('.').replaceFirstChar { it.uppercase() }
      Quad(label, category(pkg, info), ms, pkg)
    }
    val cats = apps.groupBy { it.second }.map { (k, v) -> mapOf("k" to k, "m" to (v.sumOf { it.third } / 60_000L).toInt()) }.filter { (it["m"] as Int) > 0 }.sortedByDescending { it["m"] as Int }
    val total = perApp.values.sum()
    val c = Calendar.getInstance().apply { timeInMillis = start }
    return mapOf(
      "day" to String.format("%04d-%02d-%02d", c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH)),
      "total" to (total / 60_000L).toInt(),
      "cats" to cats,
      "apps" to apps.take(12).map { mapOf("n" to it.first, "c" to it.second, "m" to (it.third / 60_000L).toInt(), "p" to it.fourth) },
      "pickups" to pickups,
      "longest" to (longest / 60_000L).toInt(),
      "late" to (late / 60_000L).toInt(),
    )
  }

  /** Well-known apps by name first (many don't declare a category), then what the app says about itself. */
  private fun category(pkg: String, info: ApplicationInfo?): String {
    KNOWN.entries.firstOrNull { (prefix, _) -> pkg == prefix || pkg.startsWith("$prefix.") }?.let { return it.value }
    if (info == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return "other"
    if (info.flags and ApplicationInfo.FLAG_IS_GAME != 0) return "games"
    return when (info.category) {
      ApplicationInfo.CATEGORY_GAME -> "games"
      ApplicationInfo.CATEGORY_SOCIAL -> "social"
      ApplicationInfo.CATEGORY_VIDEO -> "video"
      ApplicationInfo.CATEGORY_AUDIO -> "music"
      ApplicationInfo.CATEGORY_NEWS -> "browsing"
      ApplicationInfo.CATEGORY_PRODUCTIVITY -> "work"
      ApplicationInfo.CATEGORY_IMAGE -> "social"
      else -> "other"
    }
  }

  private data class Quad(val first: String, val second: String, val third: Long, val fourth: String)

  companion object {
    val KNOWN = mapOf(
      "com.instagram.android" to "social", "com.facebook.katana" to "social", "com.facebook.lite" to "social", "com.snapchat.android" to "social",
      "com.twitter.android" to "social", "com.reddit.frontpage" to "social", "com.linkedin.android" to "social", "com.pinterest" to "social",
      "in.mohalla.sharechat" to "social", "in.mohalla.video" to "social", "com.eterno.shortvideos" to "social", "com.zhiliaoapp.musically" to "social",
      "com.instagram.barcelona" to "social",
      "com.whatsapp" to "messaging", "com.whatsapp.w4b" to "messaging", "org.telegram.messenger" to "messaging", "com.google.android.apps.messaging" to "messaging",
      "com.facebook.orca" to "messaging", "org.thoughtcrime.securesms" to "messaging", "com.discord" to "messaging",
      "com.google.android.youtube" to "video", "com.netflix.mediaclient" to "video", "in.startv.hotstar" to "video", "com.jio.media.ondemand" to "video",
      "com.amazon.avod.thirdpartyclient" to "video", "com.mxtech.videoplayer.ad" to "video", "com.graymatrix.did" to "video", "com.sonyliv" to "video",
      "com.spotify.music" to "music", "com.jio.media.jiobeats" to "music", "com.gaana" to "music", "com.google.android.apps.youtube.music" to "music",
      "com.android.chrome" to "browsing", "org.mozilla.firefox" to "browsing", "com.brave.browser" to "browsing", "com.opera.browser" to "browsing",
      "com.microsoft.emmx" to "browsing", "com.google.android.googlequicksearchbox" to "browsing",
      "com.google.android.gm" to "work", "com.microsoft.teams" to "work", "com.Slack" to "work", "us.zoom.videomeetings" to "work",
      "com.google.android.apps.docs" to "work", "com.google.android.apps.classroom" to "work", "com.byjus.thelearningapp" to "work", "org.khanacademy.android" to "work",
      "com.pubg.imobile" to "games", "com.dts.freefireth" to "games", "com.dts.freefiremax" to "games", "com.king.candycrushsaga" to "games",
      "com.supercell.clashofclans" to "games", "com.mojang.minecraftpe" to "games", "com.roblox.client" to "games", "com.ludo.king" to "games",
    )
  }
}
