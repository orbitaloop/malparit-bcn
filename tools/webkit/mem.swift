// The WebKit of macOS in a small window, for tools/wkmem.mjs: opens a page, runs a script before it and others once window.__ready is true. No pictures.
// mem <url> <w>x<h> <timeout s> <file to run before the page, or -> [<js> ...]
import Cocoa
import WebKit
setvbuf(stdout, nil, _IONBF, 0)
let A = CommandLine.arguments, size = A[2].split(separator: "x").map { Double($0)! }, limit = Double(A[3])!, scripts = Array(A.dropFirst(5))
class App: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKScriptMessageHandler {
  var win: NSWindow!, web: WKWebView!, t0 = Date(), k = 0, activity: NSObjectProtocol?
  func applicationDidFinishLaunching(_ n: Notification) {
    let c = WKWebViewConfiguration(); c.mediaTypesRequiringUserActionForPlayback = []; c.websiteDataStore = .nonPersistent()
    let log = "for (const k of ['error','warn']) { const o = console[k]; console[k] = (...a) => { try { webkit.messageHandlers.log.postMessage(k + ' ' + a.map(x => x && x.stack ? x + ' ' + x.stack : String(x)).join(' ').slice(0, 500)) } catch (e) {} ; o.apply(console, a) } } addEventListener('error', e => webkit.messageHandlers.log.postMessage('pageerror ' + e.message)); addEventListener('unhandledrejection', e => webkit.messageHandlers.log.postMessage('rejection ' + e.reason));"
    for s in [log, A[4] == "-" ? "" : (try? String(contentsOfFile: A[4], encoding: .utf8)) ?? ""] { c.userContentController.addUserScript(WKUserScript(source: s, injectionTime: .atDocumentStart, forMainFrameOnly: true)) }
    c.userContentController.add(self, name: "log"); win = NSWindow(contentRect: NSRect(x: 40, y: 40, width: size[0], height: size[1]), styleMask: [.titled], backing: .buffered, defer: false); win.title = "MALPARIT! memory test"
    web = WKWebView(frame: NSRect(x: 0, y: 0, width: size[0], height: size[1]), configuration: c); web.navigationDelegate = self; win.contentView = web; win.orderFrontRegardless()
    // the page must go on drawing when another window covers this one
    if web.responds(to: NSSelectorFromString("_setWindowOcclusionDetectionEnabled:")) { web.setValue(false, forKey: "windowOcclusionDetectionEnabled") }; activity = ProcessInfo.processInfo.beginActivity(options: [.userInitiated, .latencyCritical], reason: "test")
    web.load(URLRequest(url: URL(string: A[1])!)); poll()
  }
  func userContentController(_ u: WKUserContentController, didReceive m: WKScriptMessage) { print("[page]", m.body) }
  func webViewWebContentProcessDidTerminate(_ w: WKWebView) { print("WEB PROCESS KILLED after", Int(Date().timeIntervalSince(t0)), "s"); exit(5) }
  func webView(_ w: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error) { print("FAIL", e); exit(2) }
  func poll() { web.evaluateJavaScript("window.__ready===true") { r, _ in
    if (r as? Bool) == true { print("ready after", Int(Date().timeIntervalSince(self.t0)), "s"); self.next() }
    else if Date().timeIntervalSince(self.t0) > limit { print("NOT READY after", limit, "s"); exit(3) }
    else { DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { self.poll() } } } }
  func next() { if k >= scripts.count { exit(0) }; let js = scripts[k]; k += 1
    web.callAsyncJavaScript("return await (" + js + ")", arguments: [:], in: nil, in: .page) { r in
      switch r { case .success(let v): print("eval\(self.k):", v); case .failure(let e): print("eval\(self.k) ERROR", e) }; self.next() } }
}
let app = NSApplication.shared; app.setActivationPolicy(.accessory); let d = App(); app.delegate = d; app.run()
