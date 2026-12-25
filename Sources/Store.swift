import SwiftUI
import CoreText

struct Todo: Codable, Identifiable { var id = UUID(); var text: String; var done = false }
struct Habit: Codable, Identifiable { var id = UUID(); var name: String; var done: Set<String> = [] }
struct Expense: Codable, Identifiable { var id = UUID(); var day: String; var amount: Int; var memo: String; var every = "없음"; var end: String? }
struct Sticker: Codable, Identifiable { var id = UUID(); var png: Data; var x: Double; var y: Double; var scale = 1.0; var angle = 0.0 }
struct DB: Codable {
    var diary: [String: String] = [:]
    var events: [String: String] = [:]
    var todos: [String: [Todo]] = [:]
    var habits: [Habit] = []
    var expenses: [Expense] = []
    var stickers: [Sticker] = []
    var highlight = ""
    var fontName = ""
    var fontData: Data?
    var scale = 1.0
}

let cal = Calendar.current
let keyFormat: DateFormatter = { let f = DateFormatter(); f.locale = Locale(identifier: "en_US_POSIX"); f.calendar = Calendar(identifier: .gregorian); f.dateFormat = "yyyy-MM-dd"; return f }()
extension Date {
    var key: String { keyFormat.string(from: self) }
    func add(_ n: Int, _ c: Calendar.Component = .day) -> Date { cal.date(byAdding: c, value: n, to: self)! }
    var weekStart: Date { cal.dateInterval(of: .weekOfYear, for: self)!.start }
    func text(_ format: String) -> String { let f = DateFormatter(); f.locale = Locale(identifier: "ko_KR"); f.dateFormat = format; return f.string(from: self) }
}

final class Store: ObservableObject {
    @Published var db = DB() { didSet { scheduleSave() } }
    private var pending: DispatchWorkItem?
    private var canSave = true
    private let url = URL.documentsDirectory.appending(path: "diary.json")

    init() {
        if let data = try? Data(contentsOf: url) {
            if let saved = try? JSONDecoder().decode(DB.self, from: data) { db = saved } else { canSave = false }
        }
        registerFont()
    }
    private func scheduleSave() {
        pending?.cancel()
        let work = DispatchWorkItem { [weak self] in self?.save() }
        pending = work
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.8, execute: work)
    }
    func save() { if canSave { try? JSONEncoder().encode(db).write(to: url, options: .atomic) } }

    @discardableResult func registerFont() -> String? {
        guard let data = db.fontData, let provider = CGDataProvider(data: data as CFData), let font = CGFont(provider) else { return nil }
        CTFontManagerRegisterGraphicsFont(font, nil)
        return font.postScriptName as String?
    }
    func font(_ size: CGFloat) -> Font {
        db.fontName.isEmpty ? .system(size: size * db.scale) : .custom(db.fontName, fixedSize: size * db.scale)
    }
    func expenses(on date: Date) -> [Expense] {
        let k = date.key
        return db.expenses.filter { e in
            guard k >= e.day, e.end.map({ k <= $0 }) ?? true, let start = keyFormat.date(from: e.day) else { return false }
            switch e.every {
            case "매일": return true
            case "매주": return cal.component(.weekday, from: date) == cal.component(.weekday, from: start)
            case "매월":
                let last = cal.range(of: .day, in: .month, for: date)!.count
                return cal.component(.day, from: date) == min(cal.component(.day, from: start), last)
            default: return k == e.day
            }
        }
    }
    func text(_ path: WritableKeyPath<DB, [String: String]>, _ key: String) -> Binding<String> {
        Binding(get: { self.db[keyPath: path][key] ?? "" }, set: { self.db[keyPath: path][key] = $0.isEmpty ? nil : $0 })
    }
}

@main struct DakkuApp: App {
    @StateObject var store = Store()
    @Environment(\.scenePhase) var phase
    var body: some Scene {
        WindowGroup {
            TabView {
                Home().tabItem { Label("홈", systemImage: "house") }
                CalendarPage().tabItem { Label("캘린더", systemImage: "calendar") }
                DiaryPage().tabItem { Label("일기", systemImage: "book") }
                TodoPage().tabItem { Label("할 일", systemImage: "checklist") }
                MoneyPage().tabItem { Label("가계부", systemImage: "wonsign.circle") }
            }
            .environmentObject(store)
            .font(store.font(16))
            .tint(Color(red: 0.25, green: 0.45, blue: 0.5))
            .preferredColorScheme(.light)
            .onChange(of: phase) { store.save() }
        }
    }
}
