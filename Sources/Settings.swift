import SwiftUI
import UniformTypeIdentifiers

struct Backup: FileDocument {
    static var readableContentTypes: [UTType] { [.json] }
    var data: Data
    init(data: Data) { self.data = data }
    init(configuration: ReadConfiguration) throws { data = configuration.file.regularFileContents ?? Data() }
    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper { FileWrapper(regularFileWithContents: data) }
}

struct SettingsPage: View {
    @EnvironmentObject var s: Store
    let decorate: () -> Void
    @State var picking = false
    @State var importing = false
    @State var restoring = false
    @State var exporting = false
    @State var message = ""
    var body: some View {
        Form {
            Button("홈화면 꾸미기", action: decorate)
            fontSection
            backupSection
            Text(message)
        }
        .sheet(isPresented: $picking) { FontPicker(pick: { s.db.fontName = $0; s.db.fontData = nil }) }
    }
    var fontSection: some View {
        Section("글꼴") {
            Text("가나다라 오늘의 일기 123").font(s.font(18))
            Button("아이폰 서체에서 고르기") { picking = true }
            Button("TTF 파일 넣기") { importing = true }
                .fileImporter(isPresented: $importing, allowedContentTypes: [.font]) { importFont($0) }
            Button("기본 글꼴") { s.db.fontName = ""; s.db.fontData = nil }
            Text("글자 크기 \(Int((s.db.scale * 100).rounded()))%")
            Slider(value: $s.db.scale, in: 0.6...1.2, step: 0.05)
        }
    }
    var backupSection: some View {
        Section("백업 (저장 위치를 iCloud Drive로)") {
            Button("백업 내보내기") { exporting = true }
                .fileExporter(isPresented: $exporting, document: exporting ? backup : nil, contentType: .json, defaultFilename: "diary-\(Date().key)") { _ in }
            Button("백업에서 복원 (현재 내용 덮어씀)") { restoring = true }
                .fileImporter(isPresented: $restoring, allowedContentTypes: [.json]) { restore($0) }
        }
    }
    var backup: Backup { Backup(data: (try? JSONEncoder().encode(s.db)) ?? Data()) }
    func importFont(_ result: Result<URL, Error>) {
        guard let data = read(result) else { return }
        let old = s.db.fontData
        s.db.fontData = data
        if let name = s.registerFont() { s.db.fontName = name } else { s.db.fontData = old; message = "글꼴을 읽지 못했어요" }
    }
    func restore(_ result: Result<URL, Error>) {
        if let data = read(result), let db = try? JSONDecoder().decode(DB.self, from: data) {
            s.db = db; s.registerFont(); message = "복원했어요"
        } else { message = "백업 파일이 아니에요" }
    }
    func read(_ result: Result<URL, Error>) -> Data? {
        guard let url = try? result.get() else { return nil }
        let access = url.startAccessingSecurityScopedResource()
        defer { if access { url.stopAccessingSecurityScopedResource() } }
        return try? Data(contentsOf: url)
    }
}

struct FontPicker: UIViewControllerRepresentable {
    let pick: (String) -> Void
    func makeCoordinator() -> Coordinator { Coordinator(pick) }
    func makeUIViewController(context: Context) -> UIFontPickerViewController {
        let c = UIFontPickerViewController.Configuration()
        c.includeFaces = true
        let v = UIFontPickerViewController(configuration: c)
        v.delegate = context.coordinator
        return v
    }
    func updateUIViewController(_ v: UIFontPickerViewController, context: Context) {}
    final class Coordinator: NSObject, UIFontPickerViewControllerDelegate {
        let pick: (String) -> Void
        init(_ p: @escaping (String) -> Void) { pick = p }
        func fontPickerViewControllerDidPickFont(_ v: UIFontPickerViewController) {
            if let d = v.selectedFontDescriptor { pick(d.postscriptName) }
            v.dismiss(animated: true)
        }
    }
}
