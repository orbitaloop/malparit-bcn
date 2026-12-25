// A small window with the WebKit of macOS (the engine of Safari): opens a page, waits, runs scripts, saves pictures.
// wk <url> <out-prefix> <w>x<h> <timeout s> <js> [<js> ...]
import Cocoa
import WebKit
let A = CommandLine.arguments
let size = A[3].split(separator: "x").map { Double($0)! }, limit = Double(A[4])!, scripts = Array(A.dropFirst(5))
class App: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKScriptMessageHandler {
  var win: NSWindow!, web: WKWebView!, t0 = Date(), k = 0
  func applicationDidFinishLaunching(_ n: Notification) {
    let c = WKWebViewConfiguration(); c.mediaTypesRequiringUserActionForPlayback = []; c.websiteDataStore = .nonPersistent()
    let js = "for (const k of ['error','warn']) { const o = console[k]; console[k] = (...a) => { try { webkit.messageHandlers.log.postMessage(k + ' ' + a.map(x => x && x.stack ? x + ' ' + x.stack : typeof x === 'object' ? JSON.stringify(x) : String(x)).join(' ').slice(0, 700)) } catch (e) {} ; o.apply(console, a) } } addEventListener('error', e => webkit.messageHandlers.log.postMessage('pageerror ' + e.message + ' ' + (e.filename || '') + ':' + e.lineno)); addEventListener('unhandledrejection', e => webkit.messageHandlers.log.postMessage('rejection ' + (e.reason && e.reason.stack || e.reason)))"
    c.userContentController.addUserScript(WKUserScript(source: js, injectionTime: .atDocumentStart, forMainFrameOnly: true)); c.userContentController.add(self, name: "log")
    win = NSWindow(contentRect: NSRect(x: 40, y: 40, width: size[0], height: size[1]), styleMask: [.titled], backing: .buffered, defer: false); win.title = "MALPARIT! test WebKit"
    web = WKWebView(frame: NSRect(x: 0, y: 0, width: size[0], height: size[1]), configuration: c); web.navigationDelegate = self; win.contentView = web; win.orderFrontRegardless()
    web.load(URLRequest(url: URL(string: A[1])!)); poll()
  }
  func userContentController(_ u: WKUserContentController, didReceive m: WKScriptMessage) { print("[page]", m.body); fflush(stdout) }
  func webViewWebContentProcessDidTerminate(_ w: WKWebView) { print("WEB PROCESS KILLED after", Int(Date().timeIntervalSince(t0)), "s"); exit(5) }
  func webView(_ w: WKWebView, didFail n: WKNavigation!, withError e: Error) { print("FAIL", e) }
  func webView(_ w: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error) { print("FAIL", e); exit(2) }
  func poll() { web.evaluateJavaScript("window.__ready===true") { r, _ in
    if (r as? Bool) == true { print("ready after", Int(Date().timeIntervalSince(self.t0)), "s"); DispatchQueue.main.asyncAfter(deadline: .now() + 2) { self.shot("0") { self.next() } } }
    else if Date().timeIntervalSince(self.t0) > limit { print("NOT READY after", limit, "s"); self.shot("0") { exit(3) } }
    else { DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { self.poll() } } } }
  func shot(_ s: String, _ f: @escaping () -> Void) { web.takeSnapshot(with: nil) { im, e in
    if let im = im, let t = im.tiffRepresentation, let b = NSBitmapImageRep(data: t), let p = b.representation(using: .png, properties: [:]) { try? p.write(to: URL(fileURLWithPath: A[2] + "-" + s + ".png")) } else { print("snapshot", e as Any) }; f() } }
  func next() { if k >= scripts.count { exit(0) }; let js = scripts[k]; k += 1
    web.callAsyncJavaScript("return await (" + js + ")", arguments: [:], in: nil, in: .page) { r in
      switch r { case .success(let v): print("eval\(self.k):", v); case .failure(let e): print("eval\(self.k) ERROR", e) }; fflush(stdout)
      self.shot(String(self.k)) { self.next() } } }
}
let app = NSApplication.shared; app.setActivationPolicy(.accessory); let d = App(); app.delegate = d; app.run()
