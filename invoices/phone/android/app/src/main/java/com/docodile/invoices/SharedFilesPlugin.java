package com.docodile.invoices;

import android.content.ClipData;
import android.content.ContentResolver;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Logger;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.json.JSONArray;

/**
 * Files shared into the app ("Share" to Docodile) or opened with it ("Open with").
 * Each file is copied into the app's cache folder, because the permission to read
 * another app's file ends with the intent. The page reads the copies through
 * Capacitor.convertFileSrc and then calls clear(). Nothing leaves the phone.
 *
 * getShared()  → { files: [{ name, type, size, path }], skipped }
 * clear({ paths? }) deletes those copies (all of them without paths)
 * event "shared" with the same object when a file arrives while the app is open
 */
@CapacitorPlugin(name = "SharedFiles")
public class SharedFilesPlugin extends Plugin {

    private static final long MAX_TOTAL = 500L * 1024 * 1024;
    private static final int MAX_FILES = 50;
    private static final String HANDLED = "com.docodile.invoices.SHARED_HANDLED";

    // Copies the page hasn't cleared yet. Only touched on the bridge's task thread.
    private final List<JSObject> pending = new ArrayList<>();
    private int skipped = 0;

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        if (intent == null || intent.getBooleanExtra(HANDLED, false)) return;
        // Reopening the app from Recents hands back the old intent; its files are gone.
        if ((intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        final List<Uri> uris = urisOf(intent);
        if (uris.isEmpty()) return;
        intent.putExtra(HANDLED, true);
        final String intentType = intent.getType();
        // Copy off the main thread. Plugin calls run on the same thread, so a
        // getShared() made meanwhile waits for the copies.
        execute(() -> {
            JSArray added = new JSArray();
            int tooBig = 0;
            long total = 0;
            for (JSObject file : pending) total += file.optLong("size", 0);
            for (Uri uri : uris) {
                if (pending.size() >= MAX_FILES) {
                    tooBig++;
                    continue;
                }
                JSObject file = copy(uri, intentType, MAX_TOTAL - total);
                if (file == null) {
                    tooBig++;
                    continue;
                }
                total += file.optLong("size", 0);
                pending.add(file);
                added.put(file);
            }
            skipped += tooBig;
            JSObject event = new JSObject();
            event.put("files", added);
            event.put("skipped", tooBig);
            notifyListeners("shared", event);
        });
    }

    @PluginMethod
    public void getShared(PluginCall call) {
        JSObject result = new JSObject();
        result.put("files", new JSArray(pending));
        result.put("skipped", skipped);
        skipped = 0;
        call.resolve(result);
    }

    @PluginMethod
    public void clear(PluginCall call) {
        JSArray paths = call.getArray("paths", null);
        List<JSObject> keep = new ArrayList<>();
        for (JSObject file : pending) {
            String path = file.optString("path");
            if (paths == null || contains(paths, path)) {
                // Only ever delete inside our own folder.
                File copy = new File(path);
                if (sharedDir().equals(copy.getParentFile()) && !copy.delete()) Logger.debug("SharedFiles", "A copy was already gone");
            } else {
                keep.add(file);
            }
        }
        pending.clear();
        pending.addAll(keep);
        call.resolve();
    }

    private static boolean contains(JSONArray list, String value) {
        for (int i = 0; i < list.length(); i++) if (value.equals(list.optString(i))) return true;
        return false;
    }

    private File sharedDir() {
        return new File(getContext().getCacheDir(), "shared");
    }

    /** The content:// addresses in a Share or Open with intent. */
    @SuppressWarnings("deprecation")
    private static List<Uri> urisOf(Intent intent) {
        List<Uri> uris = new ArrayList<>();
        String action = intent.getAction();
        if (Intent.ACTION_VIEW.equals(action)) {
            addContent(uris, intent.getData());
        } else if (Intent.ACTION_SEND.equals(action)) {
            Object stream = intent.getParcelableExtra(Intent.EXTRA_STREAM);
            if (stream instanceof Uri) addContent(uris, (Uri) stream);
        } else if (Intent.ACTION_SEND_MULTIPLE.equals(action)) {
            ArrayList<Uri> streams = intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
            if (streams != null) for (Uri uri : streams) addContent(uris, uri);
        } else {
            return uris;
        }
        // Some apps put the files only in the clip data.
        ClipData clip = intent.getClipData();
        if (clip != null) for (int i = 0; i < clip.getItemCount(); i++) addContent(uris, clip.getItemAt(i).getUri());
        return uris;
    }

    private static void addContent(List<Uri> uris, Uri uri) {
        if (uri != null && ContentResolver.SCHEME_CONTENT.equals(uri.getScheme()) && !uris.contains(uri)) uris.add(uri);
    }

    /** Copies one file into the cache folder, or returns null if it can't be read or is over the limit. */
    private JSObject copy(Uri uri, String intentType, long room) {
        ContentResolver resolver = getContext().getContentResolver();
        String name = null;
        try (Cursor cursor = resolver.query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            if (cursor != null && cursor.moveToFirst() && !cursor.isNull(0)) name = cursor.getString(0);
        } catch (Exception e) {
            Logger.debug("SharedFiles", "No name for a shared file");
        }
        String type = resolver.getType(uri);
        if (type == null || type.isEmpty() || type.endsWith("/*")) type = intentType != null && !intentType.endsWith("/*") ? intentType : "";

        File dir = sharedDir();
        if (!dir.isDirectory() && !dir.mkdirs()) return null;
        // The name is only shown to the person; the copy's own name is random.
        File target = new File(dir, UUID.randomUUID().toString());
        long size = 0;
        try (InputStream in = resolver.openInputStream(uri); OutputStream out = new FileOutputStream(target)) {
            if (in == null) throw new IOException("No stream");
            byte[] buffer = new byte[64 * 1024];
            int read;
            while ((read = in.read(buffer)) != -1) {
                size += read;
                if (size > room) throw new IOException("Over the limit");
                out.write(buffer, 0, read);
            }
        } catch (Exception e) {
            if (!target.delete()) Logger.debug("SharedFiles", "Nothing to remove");
            return null;
        }
        JSObject file = new JSObject();
        file.put("name", cleanName(name));
        file.put("type", type);
        file.put("size", size);
        file.put("path", target.getAbsolutePath());
        return file;
    }

    /** A display name without folders, control characters or characters that trouble file systems. */
    static String cleanName(String name) {
        if (name == null) return "Shared file";
        String clean = name.replaceAll(".*[/\\\\]", "").replaceAll("[\\p{Cntrl}:*?\"<>|]", "_").trim();
        if (clean.length() > 180) clean = clean.substring(clean.length() - 180);
        if (clean.isEmpty() || clean.equals(".") || clean.equals("..")) return "Shared file";
        return clean;
    }
}
