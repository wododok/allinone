import SwiftUI
import UniformTypeIdentifiers

struct Home: View {
    @EnvironmentObject var s: Store
    @State var editing = false
    @State var settings = false
    @State var pressed: CGPoint?
    @State var selected: UUID?
    @State var day: DayID?
    let today = Date()
    var body: some View {
        VStack(spacing: 0) {
            header
            ScrollView {
                content
                    .padding(12)
                    .allowsHitTesting(!editing)
                    .overlay { if editing { LongPress(action: { pressed = $0 }, tap: { pressed = nil; selected = nil }) } }
                    .overlay(alignment: .topLeading) { stickerLayer }
                    .coordinateSpace(name: "page")
            }
        }
        .sheet(isPresented: $settings) { SettingsPage(decorate: { settings = false; editing = true }) }
        .sheet(item: $day) { DayEditor(title: $0.date.text("M월 d일 일정"), text: s.text(\.events, $0.id)) }
    }
    var header: some View {
        HStack {
            Text(today.text("M월 d일 EEEE")).font(s.font(22))
            Spacer()
            if editing { Button("완료") { editing = false; pressed = nil; selected = nil } }
            else { Button { settings = true } label: { Image(systemName: "gearshape") } }
        }.padding(.horizontal).padding(.vertical, 8)
    }
    var content: some View {
        VStack(spacing: 16) {
            MonthGrid(start: today.weekStart, count: 14) { day = DayID(date: $0) }
            TextField("오늘의 하이라이트 문장", text: $s.db.highlight, axis: .vertical)
                .multilineTextAlignment(.center).font(s.font(18))
                .frame(maxWidth: .infinity).frame(height: 114)
            HStack(alignment: .top) { TodoList(day: today.key); HabitList(day: today.key) }
            VStack(alignment: .leading) {
                Text("오늘의 일기").bold()
                TextField("오늘은…", text: s.text(\.diary, today.key), axis: .vertical).lineLimit(4...)
            }.frame(maxWidth: .infinity, alignment: .leading)
            MoneyList(date: today)
        }
    }
    var stickerLayer: some View {
        ZStack(alignment: .topLeading) {
            Color.clear.allowsHitTesting(false)
            ForEach($s.db.stickers) { $st in
                StickerView(st: $st, editing: editing, selected: $selected, delete: { remove(st.id) })
            }
            if let p = pressed { Button("붙여넣기") { paste(p) }.buttonStyle(.borderedProminent).position(p) }
        }
    }
    func remove(_ id: UUID) { s.db.stickers.removeAll { $0.id == id } }
    func paste(_ p: CGPoint) {
        let board = UIPasteboard.general
        if let data = board.data(forPasteboardType: UTType.png.identifier) ?? board.image?.pngData() {
            s.db.stickers.append(Sticker(png: data, x: p.x, y: p.y))
        }
        pressed = nil
    }
}

struct StickerView: View {
    @Binding var st: Sticker
    let editing: Bool
    @Binding var selected: UUID?
    let delete: () -> Void
    @GestureState var move = CGSize.zero
    @GestureState var zoom: CGFloat = 1
    @GestureState var turn = Angle.zero
    var body: some View {
        if let image = UIImage(data: st.png) {
            picture(image)
        }
    }
    func picture(_ image: UIImage) -> some View {
        let width: CGFloat = 160 * CGFloat(st.scale) * zoom
        let height: CGFloat = width * image.size.height / max(image.size.width, 1)
        let x = CGFloat(st.x) + move.width
        let y = CGFloat(st.y) + move.height
        return Image(uiImage: image).resizable().scaledToFit()
            .frame(width: width, height: height)
            .contentShape(Rectangle())
            .rotationEffect(Angle.degrees(st.angle) + turn)
            .overlay(alignment: .topTrailing) {
                if editing && selected == st.id { Button(action: delete) { Image(systemName: "xmark.circle.fill").font(.title) } }
            }
            .position(x: x, y: y)
            .onTapGesture { selected = st.id }
            .gesture(drag)
            .simultaneousGesture(pinch)
            .simultaneousGesture(rotate)
            .allowsHitTesting(editing)
    }
    var drag: some Gesture {
        DragGesture(coordinateSpace: .named("page"))
            .updating($move) { v, state, _ in state = v.translation }
            .onEnded { v in st.x += Double(v.translation.width); st.y += Double(v.translation.height) }
    }
    var pinch: some Gesture {
        MagnifyGesture()
            .updating($zoom) { v, state, _ in state = v.magnification }
            .onEnded { v in st.scale = min(max(st.scale * Double(v.magnification), 0.2), 5) }
    }
    var rotate: some Gesture {
        RotateGesture()
            .updating($turn) { v, state, _ in state = v.rotation }
            .onEnded { v in st.angle += v.rotation.degrees }
    }
}

struct LongPress: UIViewRepresentable {
    let action: (CGPoint) -> Void
    let tap: () -> Void
    func makeCoordinator() -> Coordinator { Coordinator(self) }
    func makeUIView(context: Context) -> UIView {
        let v = UIView()
        v.addGestureRecognizer(UILongPressGestureRecognizer(target: context.coordinator, action: #selector(Coordinator.long)))
        v.addGestureRecognizer(UITapGestureRecognizer(target: context.coordinator, action: #selector(Coordinator.short)))
        return v
    }
    func updateUIView(_ v: UIView, context: Context) { context.coordinator.parent = self }
    final class Coordinator: NSObject {
        var parent: LongPress
        init(_ p: LongPress) { parent = p }
        @objc func long(_ g: UILongPressGestureRecognizer) { if g.state == .began { parent.action(g.location(in: g.view)) } }
        @objc func short() { parent.tap() }
    }
}
