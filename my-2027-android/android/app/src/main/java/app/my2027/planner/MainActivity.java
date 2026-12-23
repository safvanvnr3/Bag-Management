package app.my2027.planner;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(ScreenPlugin.class);
        registerPlugin(DiskPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // The page scrolls inside itself, so the web view's own bars would only flash while it opens
        getBridge().getWebView().setVerticalScrollBarEnabled(false);
        getBridge().getWebView().setHorizontalScrollBarEnabled(false);
    }
}
