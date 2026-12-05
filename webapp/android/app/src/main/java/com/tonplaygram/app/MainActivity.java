package com.tonplaygram.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(PushReadinessPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
