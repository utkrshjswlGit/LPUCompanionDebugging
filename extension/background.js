chrome.action.onClicked.addListener(async (tab) => {
  try {
    // Grab ALL cookies for ums.lpu.in (HttpOnly, cf_clearance, everything)
    const cookies = await chrome.cookies.getAll({ url: "https://ums.lpu.in" });

    if (cookies && cookies.length > 0) {
      // Combine them into a single massive cookie string
      const cookieString = cookies.map(c => `${c.name}=${c.value}`).join("; ");
      
      // Look for any currently open Predictor tab (localhost or deployed)
      const openTabs = await chrome.tabs.query({});
      const predictorTab = openTabs.find(t => 
        t.url && (t.url.includes("localhost:30") || (t.title && t.title.includes("Predictor")))
      );

      let targetOrigin = "http://localhost:3000"; // Fallback
      
      if (predictorTab) {
        // Extract the exact port/URL from the open tab
        const urlObj = new URL(predictorTab.url);
        targetOrigin = urlObj.origin;
        
        // Update the existing tab and focus it
        const predictorUrl = `${targetOrigin}/?token=${encodeURIComponent(cookieString)}`;
        chrome.tabs.update(predictorTab.id, { url: predictorUrl, active: true });
        chrome.windows.update(predictorTab.windowId, { focused: true });
      } else {
        // If they closed the predictor, open a new tab with fallback
        const predictorUrl = `${targetOrigin}/?token=${encodeURIComponent(cookieString)}`;
        chrome.tabs.create({ url: predictorUrl });
      }
    } else {
      // Token not found. Tell user to log in to LPU first.
      chrome.tabs.create({ url: "https://ums.lpu.in/lpuums/" });
      // Execute a quick alert on the new tab
      chrome.scripting.executeScript({
        target: { tabId: tab.id }, // We can't alert on a new tab easily, but opening the login page is sufficient.
        func: () => alert("Session token not found. Please log in to UMS first, then click the extension icon again.")
      }).catch(() => {});
    }
  } catch (error) {
    console.error("Error reading cookies:", error);
  }
});
