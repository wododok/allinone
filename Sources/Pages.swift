import SwiftUI

struct DayID: Identifiable { let date: Date; var id: String { date.key } }

struct MonthGrid: View {
    @EnvironmentObject var s: Store
    let start: Date
    let count: Int
    let tap: (Date) -> Void
    var body: some View {
        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 2), count: 7), spacing: 2) {
            ForEach(0..<count, id: \.self) { i in
                let d = start.add(i)
                VStack(spacing: 2) {
                    Text(d.text("d")).font(s.font(14)).bold(cal.isDateInToday(d))
                    Text(s.db.events[d.key] ?? "").font(s.font(9)).lineLimit(2)
                    Spacer(minLength: 0)
                }
                .frame(maxWidth: .infinity).frame(height: 56)
                .background(cal.isDateInToday(d) ? Color.teal.opacity(0.15) : Color.gray.opacity(0.06))
                .onTapGesture { tap(d) }
            }
        }
    }
}

struct DayEditor: View {
    @EnvironmentObject var s: Store
    let title: String
    let text: Binding<String>
    var body: some View {
        VStack(alignment: .leading) {
            Text(title).font(s.font(20))
            TextEditor(text: text).font(s.font(17))
        }.padding().presentationDetents([.medium, .large])
    }
}

struct DateStepper: View {
    @EnvironmentObject var s: Store
    @Binding var date: Date
    let unit: Calendar.Component
    let title: String
    var body: some View {
        HStack {
            Button { date = date.add(-1, unit) } label: { Image(systemName: "chevron.left") }
            Spacer(); Text(title).font(s.font(20)); Spacer()
            Button { date = date.add(1, unit) } label: { Image(systemName: "chevron.right") }
        }.padding(.horizontal).buttonStyle(.borderless)
    }
}

struct CalendarPage: View {
    @EnvironmentObject var s: Store
    @State var weekly = false
    @State var date = Date()
    @State var editing: DayID?
    var body: some View {
        ScrollView {
            Picker("", selection: $weekly) { Text("먼슬리").tag(false); Text("위클리").tag(true) }.pickerStyle(.segmented).padding()
            if weekly { week } else { month }
        }
        .sheet(item: $editing) { DayEditor(title: $0.date.text("M월 d일 일정"), text: s.text(\.events, $0.id)) }
    }
    var month: some View {
        let first = cal.dateInterval(of: .month, for: date)!.start
        return VStack {
            DateStepper(date: $date, unit: .month, title: date.text("yyyy년 M월"))
            MonthGrid(start: first.weekStart, count: 42) { editing = DayID(date: $0) }.padding(8)
        }
    }
    var week: some View {
        VStack {
            DateStepper(date: $date, unit: .weekOfYear, title: date.weekStart.text("M월 d일 주"))
            ForEach(0..<7, id: \.self) { i in
                weekRow(date.weekStart.add(i))
                Divider()
            }
        }
    }
    func weekRow(_ d: Date) -> some View {
        HStack(alignment: .top) {
            Text(d.text("d E")).frame(width: 60, alignment: .leading)
            VStack(alignment: .leading) {
                Text(s.db.events[d.key] ?? " ")
                ForEach(s.db.todos[d.key] ?? []) { t in Text("· " + t.text).strikethrough(t.done).font(s.font(13)) }
            }
            Spacer()
        }
        .padding().contentShape(Rectangle()).onTapGesture { editing = DayID(date: d) }
    }
}

struct DiaryPage: View {
    @EnvironmentObject var s: Store
    @State var date = Date()
    @State var editing: DayID?
    var body: some View {
        let first = cal.dateInterval(of: .month, for: date)!.start
        let count = cal.range(of: .day, in: .month, for: date)!.count
        VStack {
            DateStepper(date: $date, unit: .month, title: date.text("yyyy년 M월"))
            ScrollView {
                LazyVStack(spacing: 14) {
                    ForEach(0..<count, id: \.self) { i in
                        if first.add(i) <= Date() { row(first.add(i)) }
                    }
                }.padding()
            }.defaultScrollAnchor(.bottom)
        }
        .sheet(item: $editing) { DayEditor(title: $0.date.text("M월 d일 E요일"), text: s.text(\.diary, $0.id)) }
    }
    @ViewBuilder func entry(_ d: Date) -> some View {
        if let t = s.db.diary[d.key] {
            HStack(alignment: .top) {
                VStack { Text(d.text("d")).font(s.font(22)); Text(d.text("E")).font(s.font(11)) }.frame(width: 44)
                Text(t).frame(maxWidth: .infinity, alignment: .leading)
            }
        } else {
            Circle().frame(width: 6, height: 6).foregroundStyle(.gray).frame(maxWidth: .infinity, minHeight: 20)
        }
    }
    func row(_ d: Date) -> some View {
        entry(d).contentShape(Rectangle()).onTapGesture { editing = DayID(date: d) }
    }
}

struct TodoList: View {
    @EnvironmentObject var s: Store
    let day: String
    @State var new = ""
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("투두").bold()
            ForEach(s.db.todos[day] ?? []) { t in
                Button { toggle(t.id) } label: { Label(t.text, systemImage: t.done ? "checkmark.square" : "square") }
                    .contextMenu { Button("삭제", role: .destructive) { s.db.todos[day]?.removeAll { $0.id == t.id } } }
            }
            TextField("+ 할 일", text: $new).onSubmit(add)
        }.frame(maxWidth: .infinity, alignment: .leading).buttonStyle(.plain)
    }
    func toggle(_ id: UUID) {
        if let i = s.db.todos[day]?.firstIndex(where: { $0.id == id }) { s.db.todos[day]![i].done.toggle() }
    }
    func add() {
        if !new.isEmpty { s.db.todos[day, default: []].append(Todo(text: new)); new = "" }
    }
}

struct HabitList: View {
    @EnvironmentObject var s: Store
    let day: String
    @State var new = ""
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("해빗").bold()
            ForEach(s.db.habits) { h in
                Button { toggle(h.id) } label: { Label(h.name, systemImage: h.done.contains(day) ? "circle.fill" : "circle") }
                    .contextMenu { Button("삭제(기록 포함)", role: .destructive) { s.db.habits.removeAll { $0.id == h.id } } }
            }
            TextField("+ 습관", text: $new).onSubmit(add)
        }.frame(maxWidth: .infinity, alignment: .leading).buttonStyle(.plain)
    }
    func toggle(_ id: UUID) {
        if let i = s.db.habits.firstIndex(where: { $0.id == id }) { s.db.habits[i].done.formSymmetricDifference([day]) }
    }
    func add() {
        if !new.isEmpty { s.db.habits.append(Habit(name: new)); new = "" }
    }
}

struct TodoPage: View {
    @EnvironmentObject var s: Store
    @State var date = Date()
    var body: some View {
        ScrollView {
            DateStepper(date: $date, unit: .day, title: date.text("M월 d일 E"))
            VStack(spacing: 24) {
                TodoList(day: date.key)
                HabitList(day: date.key)
                Text("이번 주 해빗").bold()
                ForEach(s.db.habits) { habitWeek($0) }
            }.padding()
        }
    }
    func habitWeek(_ h: Habit) -> some View {
        HStack {
            Text(h.name); Spacer()
            ForEach(0..<7, id: \.self) { i in Image(systemName: h.done.contains(date.weekStart.add(i).key) ? "circle.fill" : "circle") }
        }
    }
}

struct MoneyList: View {
    @EnvironmentObject var s: Store
    let date: Date
    @State var amount = ""
    @State var memo = ""
    @State var every = "없음"
    var body: some View {
        let list = s.expenses(on: date)
        let total = list.reduce(0) { $0 + $1.amount }
        VStack(alignment: .leading, spacing: 8) {
            Text("지출 \(total)원").bold()
            ForEach(list) { row($0) }
            input
        }
    }
    func row(_ e: Expense) -> some View {
        let title = "\(e.amount)원" + (e.every == "없음" ? "" : " ↻\(e.every)")
        return VStack(alignment: .leading) {
            Text(title)
            Text(e.memo).font(s.font(11)).foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity, alignment: .leading).contentShape(Rectangle())
        .contextMenu {
            if e.every != "없음" { Button("이 날부터 반복 중단") { stop(e) } }
            Button("삭제(반복 전체)", role: .destructive) { s.db.expenses.removeAll { $0.id == e.id } }
        }
    }
    var input: some View {
        HStack {
            TextField("금액", text: $amount).keyboardType(.numberPad).frame(width: 80)
            TextField("한줄메모", text: $memo)
            Picker("", selection: $every) { ForEach(["없음", "매일", "매주", "매월"], id: \.self) { Text($0) } }
            Button("추가", action: add)
        }
    }
    func add() {
        if let a = Int(amount) {
            s.db.expenses.append(Expense(day: date.key, amount: a, memo: memo, every: every))
            amount = ""; memo = ""; every = "없음"
        }
    }
    func stop(_ e: Expense) {
        if let i = s.db.expenses.firstIndex(where: { $0.id == e.id }) { s.db.expenses[i].end = date.add(-1).key }
    }
}

struct MoneyPage: View {
    @State var date = Date()
    var body: some View {
        ScrollView {
            DateStepper(date: $date, unit: .day, title: date.text("M월 d일 E"))
            MoneyList(date: date).id(date.key).padding()
        }
    }
}
