// AttendancePredictorScreen.js
// Step 6: React Native WebView wrapper
// Drop this into your existing React Native app and add it to the tab navigator.
//
// Installation:
//   npm install react-native-webview
//   npx pod-install   (iOS only)

import React, { useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  Platform,
} from "react-native";
import { WebView } from "react-native-webview";
import AsyncStorage from "@react-native-async-storage/async-storage";

// ── CONFIG ────────────────────────────────────────────────────────────────
const PREDICTOR_URL = "https://predictor.yourdomain.com"; // ← change this

// ── Component ─────────────────────────────────────────────────────────────
export default function AttendancePredictorScreen() {
  const webViewRef = useRef(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  // Read the session token stored by the main app login flow.
  // Adjust the AsyncStorage key to match what your app uses.
  const [urlWithToken, setUrlWithToken] = React.useState(null);

  React.useEffect(() => {
    (async () => {
      const token = await AsyncStorage.getItem("@session_token");
      const url = token
        ? `${PREDICTOR_URL}?token=${encodeURIComponent(token)}`
        : PREDICTOR_URL;
      setUrlWithToken(url);
    })();
  }, []);

  if (!urlWithToken) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#4299e1" />
        <Text style={styles.loadingText}>Loading…</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {loading && (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator size="large" color="#4299e1" />
          <Text style={styles.loadingText}>Fetching attendance…</Text>
        </View>
      )}

      {error && (
        <View style={styles.centered}>
          <Text style={styles.errorText}>⚠ Could not load predictor</Text>
          <TouchableOpacity
            style={styles.retryBtn}
            onPress={() => {
              setError(false);
              setLoading(true);
              webViewRef.current?.reload();
            }}
          >
            <Text style={styles.retryText}>Retry</Text>
          </TouchableOpacity>
        </View>
      )}

      {!error && (
        <WebView
          ref={webViewRef}
          source={{ uri: urlWithToken }}
          style={styles.webview}
          onLoadStart={() => setLoading(true)}
          onLoadEnd={() => setLoading(false)}
          onError={() => {
            setLoading(false);
            setError(true);
          }}
          // Allow cookies so university SSO works
          sharedCookiesEnabled={true}
          thirdPartyCookiesEnabled={true}
          // iOS: allow inline media
          allowsInlineMediaPlayback={true}
          // Pull-to-refresh
          pullToRefreshEnabled={true}
          // Android: hardware acceleration
          androidHardwareAccelerationDisabled={false}
        />
      )}
    </View>
  );
}

// ── Tab icon (for React Navigation bottom tab) ────────────────────────────
// Usage in your tab navigator:
//
//   import AttendancePredictorScreen from './AttendancePredictorScreen';
//
//   <Tab.Screen
//     name="AttendancePredictor"
//     component={AttendancePredictorScreen}
//     options={{
//       tabBarLabel: 'Predictor',
//       tabBarIcon: ({ color, size }) => (
//         <AttendanceTabIcon color={color} size={size} />
//       ),
//     }}
//   />

// ── Styles ────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f7f8fa",
  },
  webview: {
    flex: 1,
  },
  loadingOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#f7f8fa",
    zIndex: 10,
  },
  centered: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 16,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: "#718096",
  },
  errorText: {
    fontSize: 15,
    color: "#e53e3e",
    textAlign: "center",
  },
  retryBtn: {
    backgroundColor: "#4299e1",
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: 8,
  },
  retryText: {
    color: "#fff",
    fontWeight: "600",
    fontSize: 14,
  },
});
