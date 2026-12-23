// Loads the game in Safari's engine, in a window nobody sees, plays a little and takes a picture.
// A hidden window gets no animation frames, so messages stand in for them: says nothing about speed.
// swift tools/safari.swift <url> <out.png> [width] [height] [javascript run after loading]
import AppKit
import WebKit
let a = CommandLine.arguments, w = a.count > 3 ? Double(a[3])! : 1200, h = a.count > 4 ? Double(a[4])! : 760
final class Run: NSObject, WKNavigationDelegate, WKScriptMessageHandler {
  var view: WKWebView!, tries = 0, window: NSWindow!
  func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) { print("page:", m.body) }
  func start() {
    let c = WKWebViewConfiguration(); c.userContentController.add(self, name: "log"); c.websiteDataStore = .nonPersistent()
    c.userContentController.addUserScript(WKUserScript(source: "{const ch=new MessageChannel(),q=[];let last=0;const go=()=>{const n=performance.now();if(n-last<30){ch.port2.postMessage(0);return}last=n;for(const f of q.splice(0))f(n)};ch.port1.onmessage=go;window.requestAnimationFrame=(f)=>{q.push(f);if(q.length===1)ch.port2.postMessage(0);return 1}};addEventListener('error',e=>webkit.messageHandlers.log.postMessage('error '+e.message));addEventListener('unhandledrejection',e=>webkit.messageHandlers.log.postMessage('rejected '+e.reason));for(const k of ['error','warn']){const o=console[k];console[k]=(...x)=>{webkit.messageHandlers.log.postMessage(k+' '+x.map(String).join(' ').slice(0,900));o(...x)}}", injectionTime: .atDocumentStart, forMainFrameOnly: true))
    view = WKWebView(frame: NSRect(x: 0, y: 0, width: w, height: h), configuration: c); view.navigationDelegate = self
    window = NSWindow(contentRect: NSRect(x: -9000, y: -9000, width: w, height: h), styleMask: .borderless, backing: .buffered, defer: false); window.contentView = view; window.orderBack(nil)
    view.load(URLRequest(url: URL(string: a[1])!)); poll()
  }
  func poll() {
    tries += 1; if tries > 60 { print("never loaded"); exit(1) }
    DispatchQueue.main.asyncAfter(deadline: .now() + 1) { self.view.evaluateJavaScript("!!window.one&&!!one.game&&!document.querySelector('.loading')") { r, _ in (r as? Bool) == true ? self.play() : self.poll() } }
  }
  func play() {
    print("loaded after about", tries, "s"); let code = a.count > 5 ? a[5] : "one.skip(200);one.view.setCamera('tower')"
    view.evaluateJavaScript(code + ";window.__n=0;(function f(){__n++;requestAnimationFrame(f)})();navigator.userAgent") { r, e in print(r ?? "", e.map { "\($0)" } ?? ""); DispatchQueue.main.asyncAfter(deadline: .now() + 15) { self.shoot() } }
  }
  func shoot() {
    view.evaluateJavaScript("JSON.stringify({frames:__n,view:one.view.constructor.name,planes:one.game.world.planes.length,time:Math.round(one.game.world.time)})") { r, _ in print(r ?? "no answer")
      self.view.takeSnapshot(with: nil) { image, e in
        if let t = image?.tiffRepresentation, let p = NSBitmapImageRep(data: t)?.representation(using: .png, properties: [:]) { try! p.write(to: URL(fileURLWithPath: a[2])) } else { print("no picture", e ?? "") }
        exit(0) } }
  }
}
let app = NSApplication.shared; app.setActivationPolicy(.prohibited); let run = Run(); run.start(); app.run()
