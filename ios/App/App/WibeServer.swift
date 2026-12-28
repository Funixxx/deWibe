import UIKit
import WebKit
import Capacitor

// This view has no Capacitor bridge. Only the server can establish account identity.
private final class LoginPage: UIViewController {
    let web = WKWebView(frame:.zero)
    var finish: ((Bool)->Void)?
    override func loadView() { view = web }
    override func viewDidLoad() {
        super.viewDidLoad()
        title = "deWibe"
        navigationItem.leftBarButtonItem = UIBarButtonItem(barButtonSystemItem:.cancel,target:self,action:#selector(cancel))
        navigationItem.rightBarButtonItem = UIBarButtonItem(barButtonSystemItem:.done,target:self,action:#selector(done))
        web.load(URLRequest(url:WibeServer.site))
    }
    @objc private func cancel() { close(false) }
    @objc private func done() { close(true) }
    private func close(_ success: Bool) {
        let callback = finish
        finish = nil
        dismiss(animated:true) { callback?(success) }
    }
}

final class WibeServer: NSObject, URLSessionTaskDelegate, @unchecked Sendable {
    static let site = URL(string:"https://dewibe-pocket.gooddance128.chatgpt.site/")!
    private lazy var client: URLSession = {
        let config = URLSessionConfiguration.ephemeral
        config.httpShouldSetCookies = false
        config.httpCookieStorage = nil
        config.timeoutIntervalForRequest = 20
        return URLSession(configuration:config,delegate:self,delegateQueue:.main)
    }()

    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }

    func login(_ call:CAPPluginCall,from parent:UIViewController?) {
        guard let parent = parent, parent.presentedViewController == nil else { call.reject("Busy");return }
        let page = LoginPage()
        let nav = UINavigationController(rootViewController:page)
        nav.isModalInPresentation = true
        page.finish = { ok in
            guard ok else { call.reject("Cancelled");return }
            self.send(path:"/api/collection",body:"{\"action\":\"list\"}") { status,_ in
                if status == 200 { call.resolve() } else { call.reject("Sign in required") }
            }
        }
        parent.present(nav,animated:true)
    }

    func request(_ call:CAPPluginCall) {
        send(path:call.getString("path",""),body:call.getString("body")) { status,body in
            call.resolve(["status":status,"body":body])
        }
    }

    private func send(path:String,body:String?,done:@escaping (Int,String)->Void) {
        let search = path.hasPrefix("/api/deezer?q=") && body == nil
        guard search || ((path == "/api/chat" || path == "/api/collection") && body != nil),
              let url = URL(string:path,relativeTo:Self.site)?.absoluteURL,
              url.host == Self.site.host, url.scheme == "https" else { done(403,"{}");return }
        WKWebsiteDataStore.default().httpCookieStore.getAllCookies { all in
            let config = URLSessionConfiguration.ephemeral
            guard let store = config.httpCookieStorage else { done(503,"{}");return }
            store.setCookies(all,for:url,mainDocumentURL:Self.site)
            var req = URLRequest(url:url)
            req.allHTTPHeaderFields = HTTPCookie.requestHeaderFields(with:store.cookies(for:url) ?? [])
            req.setValue("application/json",forHTTPHeaderField:"Accept")
            if let payload = body {
                req.httpMethod = "POST"
                req.httpBody = Data(payload.utf8)
                req.setValue("application/json",forHTTPHeaderField:"Content-Type")
                req.setValue(url.lastPathComponent,forHTTPHeaderField:"x-dewibe")
            }
            self.client.dataTask(with:req) { data,response,_ in
                guard let http = response as? HTTPURLResponse else { done(503,"{}");return }
                guard http.mimeType == "application/json", let data = data, let json = String(data:data,encoding:.utf8)
                else { done(401,"{}");return }
                done(http.statusCode,json)
            }.resume()
        }
    }
}
