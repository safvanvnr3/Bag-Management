package app.my2027.planner;

import android.util.AtomicFile;
import android.util.Log;
import android.webkit.JavascriptInterface;
import com.getcapacitor.Plugin;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Keeps the planner's pages in a file. The web view writes localStorage to disk a few seconds late, so closing the app
 * right after a change would lose it. The page calls this directly (window.PlannerDisk) because it needs its data
 * before it can draw anything.
 */
@CapacitorPlugin(name = "Disk")
public class DiskPlugin extends Plugin {

    private final ExecutorService writer = Executors.newSingleThreadExecutor();
    private final AtomicReference<String> waiting = new AtomicReference<>();
    private volatile boolean healthy = true;
    private AtomicFile file;

    @Override
    public void load() {
        file = new AtomicFile(new File(getContext().getFilesDir(), "planner.json"));
        getBridge().getWebView().addJavascriptInterface(this, "PlannerDisk");
    }

    /** Takes the newest pages and returns at once. False means the last write failed. */
    @JavascriptInterface
    public boolean write(String text) {
        waiting.set(text);
        writer.execute(this::flush);
        return healthy;
    }

    /** The newest pages, or null when nothing was saved yet. */
    @JavascriptInterface
    public synchronized String read() {
        String text = waiting.get();
        if (text != null) return text;
        try {
            return new String(file.readFully(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            return null;
        }
    }

    private synchronized void flush() {
        String text = waiting.getAndSet(null);
        if (text == null) return; // a later call already wrote something newer
        FileOutputStream out = null;
        try {
            out = file.startWrite();
            out.write(text.getBytes(StandardCharsets.UTF_8));
            file.finishWrite(out);
            healthy = true;
        } catch (IOException e) {
            file.failWrite(out);
            healthy = false;
            Log.e("Planner", "The pages were not written", e);
        }
    }
}
