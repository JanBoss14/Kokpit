package pl.kokpit.app;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.session.MediaController;
import android.media.session.MediaSessionManager;
import android.media.session.PlaybackState;
import android.net.Uri;
import android.provider.Settings;
import android.speech.tts.TextToSpeech;
import android.util.Base64;
import android.view.KeyEvent;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.util.List;
import java.util.Locale;

/** Muzyka z dowolnej aplikacji i otwieranie innych aplikacji obok Kokpitu. */
@CapacitorPlugin(name = "Car")
public class CarPlugin extends Plugin {

    private TextToSpeech voice;
    private boolean ready;
    private String waiting = "";

    @Override
    public void load() {
        voice = new TextToSpeech(getContext(), status -> {
            ready = status == TextToSpeech.SUCCESS;
            if (ready) voice.setLanguage(new Locale("pl", "PL"));
            if (ready && !waiting.isEmpty()) voice.speak(waiting, TextToSpeech.QUEUE_FLUSH, null, "kokpit");
        });
    }

    /** Wskazówki głosowe. Pusty tekst ucisza. */
    @PluginMethod
    public void say(PluginCall call) {
        String text = call.getString("text", "");
        if (!ready) waiting = text;
        else if (text.isEmpty()) voice.stop();
        else voice.speak(text, TextToSpeech.QUEUE_FLUSH, null, "kokpit");
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        if (voice != null) voice.shutdown();
        super.handleOnDestroy();
    }

    /** Aktywny odtwarzacz (najpierw grający) albo null. Bez zgody rzuca SecurityException. */
    private MediaController player() {
        MediaSessionManager manager = (MediaSessionManager) getContext().getSystemService(Context.MEDIA_SESSION_SERVICE);
        List<MediaController> all = manager.getActiveSessions(new ComponentName(getContext(), MediaAccess.class));
        for (MediaController c : all) if (playing(c)) return c;
        return all.isEmpty() ? null : all.get(0);
    }

    private static boolean playing(MediaController c) {
        PlaybackState s = c.getPlaybackState();
        return s != null && s.getState() == PlaybackState.STATE_PLAYING;
    }

    @PluginMethod
    public void media(PluginCall call) {
        JSObject out = new JSObject();
        try {
            MediaController c = player();
            out.put("access", true);
            MediaMetadata m = c == null ? null : c.getMetadata();
            if (m != null) {
                String title = m.getString(MediaMetadata.METADATA_KEY_TITLE);
                String artist = m.getString(MediaMetadata.METADATA_KEY_ARTIST);
                Bitmap art = m.getBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART);
                if (art == null) art = m.getBitmap(MediaMetadata.METADATA_KEY_ART);
                String id = c.getPackageName() + "|" + title + "|" + artist + "|" + (art != null);
                out.put("id", id);
                out.put("title", title);
                out.put("artist", artist);
                out.put("app", appName(c.getPackageName()));
                out.put("playing", playing(c));
                if (art != null && !id.equals(call.getString("known", ""))) out.put("art", encode(art));
            }
        } catch (SecurityException e) {
            out.put("access", false);
        }
        call.resolve(out);
    }

    private String appName(String pkg) {
        try {
            return getContext().getPackageManager().getApplicationLabel(getContext().getPackageManager().getApplicationInfo(pkg, 0)).toString();
        } catch (Exception e) {
            return "";
        }
    }

    private static String encode(Bitmap art) {
        float k = Math.min(1f, 480f / Math.max(art.getWidth(), art.getHeight()));
        Bitmap small = Bitmap.createScaledBitmap(art, Math.max(1, Math.round(art.getWidth() * k)), Math.max(1, Math.round(art.getHeight() * k)), true);
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        small.compress(Bitmap.CompressFormat.JPEG, 82, bytes);
        return "data:image/jpeg;base64," + Base64.encodeToString(bytes.toByteArray(), Base64.NO_WRAP);
    }

    @PluginMethod
    public void key(PluginCall call) {
        String key = call.getString("key", "toggle");
        MediaController c = null;
        try {
            c = player();
        } catch (SecurityException ignored) {}
        if (c != null) {
            MediaController.TransportControls t = c.getTransportControls();
            if ("next".equals(key)) t.skipToNext();
            else if ("prev".equals(key)) t.skipToPrevious();
            else if (playing(c)) t.pause();
            else t.play();
        } else {
            int code = "next".equals(key) ? KeyEvent.KEYCODE_MEDIA_NEXT : "prev".equals(key) ? KeyEvent.KEYCODE_MEDIA_PREVIOUS : KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE;
            AudioManager audio = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
            audio.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_DOWN, code));
            audio.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_UP, code));
        }
        call.resolve();
    }

    @PluginMethod
    public void allow(PluginCall call) {
        getActivity().startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS));
        call.resolve();
    }

    /** Otwiera aplikację, a gdy jej nie ma, adres w przeglądarce. W podziale ekranu Androida trafia na drugą połowę. */
    @PluginMethod
    public void open(PluginCall call) {
        String pkg = call.getString("pkg", "");
        Intent web = new Intent(Intent.ACTION_VIEW, Uri.parse(call.getString("url", "")));
        Intent app = null;
        if (Boolean.TRUE.equals(call.getBoolean("launch", false))) app = getContext().getPackageManager().getLaunchIntentForPackage(pkg);
        else if (!pkg.isEmpty()) app = new Intent(web).setPackage(pkg);
        int flags = Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_LAUNCH_ADJACENT;
        try {
            getActivity().startActivity((app == null ? web : app).addFlags(flags));
        } catch (Exception e) {
            try {
                getActivity().startActivity(web.addFlags(flags));
            } catch (Exception e2) {
                call.reject("Brak aplikacji");
                return;
            }
        }
        call.resolve();
    }
}
