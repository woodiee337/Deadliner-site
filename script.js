const STORAGE_KEY = "deadliner.tasks.v1";
const taskForm = document.querySelector("#task-form");
const taskList = document.querySelector("#task-list");
const titleInput = document.querySelector("#task-title");
const bodyInput = document.querySelector("#note-body");
const deadlineInput = document.querySelector("#task-deadline");
const searchInput = document.querySelector("#note-search");
const emptyState = document.querySelector("#empty-state");
const toast = document.querySelector("#toast");
const filterButtons = document.querySelectorAll("[data-filter]");
const notesLink = document.querySelector('.nav-link[href="#notes"]');
const notificationsButton = document.querySelector("#notifications-button");
const installButton = document.querySelector("#install-button");

let activeFilter = "all";
let toastTimer;
let deferredInstallPrompt = null;

function readStartingNotes() {
    return [...taskList.querySelectorAll(".note-card")].map((card, index) => ({
        id: `sample-${index + 1}`,
        title: card.querySelector(".note-title")?.textContent.trim() || "",
        body: card.querySelector(".note-body")?.textContent.trim() || "",
        deadline: card.dataset.deadline || "",
        category: card.dataset.category || "",
        done: card.dataset.done === "true"
    }));
}

function loadNotes() {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved === null) return readStartingNotes();
        const parsed = JSON.parse(saved);
        if (!Array.isArray(parsed)) return readStartingNotes();
        return parsed.filter(note => note && typeof note.title === "string")
            .map((note, index) => ({
                id: typeof note.id === "string" ? note.id : `saved-${index}`,
                title: note.title.slice(0, 120),
                body: typeof note.body === "string" ? note.body.slice(0, 1000) : "",
                deadline: typeof note.deadline === "string" && /^\d{4}-\d{2}-\d{2}$/.test(note.deadline) ? note.deadline : "",
                category: typeof note.category === "string" ? note.category.slice(0, 40) : "",
                done: Boolean(note.done)
            }));
    } catch {
        return readStartingNotes();
    }
}

let notes = loadNotes();

function saveNotes() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
        return true;
    } catch {
        showToast("Не удалось сохранить заметки. Проверь настройки хранилища браузера.");
        return false;
    }
}

function showToast(message) {
    toast.textContent = message;
    toast.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove("is-visible"), 2800);
}

function todayString() {
    const now = new Date();
    const localDate = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
    return localDate.toISOString().slice(0, 10);
}

function formatDeadline(value) {
    if (!value) return "";
    const [year, month, day] = value.split("-").map(Number);
    return new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short", year: "numeric" }).format(new Date(year, month - 1, day));
}

function makeElement(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (typeof text === "string") element.textContent = text;
    return element;
}

function createNoteCard(note, index, animateId) {
    const card = makeElement("li", `note-card${note.done ? " is-done" : ""}${note.id === animateId ? " is-new" : ""}`);
    const colors = ["note-yellow", "note-green", "note-blue", "note-pink"];
    card.classList.add(colors[index % colors.length]);

    if (note.title) card.append(makeElement("h2", "note-title", note.title));
    if (note.body) card.append(makeElement("p", "note-body", note.body));

    if (note.deadline) {
        const deadline = makeElement("p", "note-deadline");
        const icon = makeElement("span", "", "◷");
        icon.setAttribute("aria-hidden", "true");
        const time = makeElement("time", "", formatDeadline(note.deadline));
        time.dateTime = note.deadline;
        deadline.append(icon, time);
        if (note.deadline < todayString() && !note.done) deadline.classList.add("is-overdue");
        if (note.deadline === todayString() && !note.done) deadline.classList.add("is-today");
        card.append(deadline);
    }

    const actions = makeElement("div", "note-actions");
    const doneLabel = makeElement("label", "done-control");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = Boolean(note.done);
    checkbox.setAttribute("aria-label", `Отметить «${note.title || note.body.slice(0, 30)}» как выполненную`);
    const doneText = makeElement("span", "", "Готово");
    doneLabel.append(checkbox, doneText);
    checkbox.addEventListener("change", () => {
        note.done = checkbox.checked;
        const saved = saveNotes();
        renderNotes();
        if (!saved) return;
        if (note.done) showToast("Заметка отмечена как выполненная.");
    });

    const deleteButton = makeElement("button", "delete-button", "Удалить");
    deleteButton.type = "button";
    deleteButton.setAttribute("aria-label", `Удалить заметку «${note.title || note.body.slice(0, 30)}»`);
    deleteButton.addEventListener("click", () => {
        deleteButton.disabled = true;
        card.classList.add("is-removing");
        window.setTimeout(() => {
            notes = notes.filter(item => item.id !== note.id);
            const saved = saveNotes();
            renderNotes();
            showToast(saved ? "Заметка удалена." : "Заметка удалена из списка, но браузер не смог сохранить изменения.");
        }, 160);
    });
    actions.append(doneLabel, deleteButton);
    card.append(actions);
    return card;
}

function renderNotes(animateId = "") {
    const query = searchInput.value.trim().toLocaleLowerCase("ru-RU");
    const visibleNotes = notes.filter(note => {
        const text = `${note.title} ${note.body}`.toLocaleLowerCase("ru-RU");
        const matchesFilter = activeFilter === "all"
            || (activeFilter === "upcoming" && Boolean(note.deadline) && !note.done)
            || (activeFilter === "done" && note.done);
        return matchesFilter && text.includes(query);
    });
    taskList.replaceChildren(...visibleNotes.map((note, index) => createNoteCard(note, index, animateId)));
    emptyState.hidden = visibleNotes.length > 0;
}

function setFilter(filter) {
    activeFilter = filter;
    filterButtons.forEach(button => {
        const selected = button.dataset.filter === filter;
        button.classList.toggle("is-active", selected);
        button.setAttribute("aria-pressed", String(selected));
    });
    notesLink.classList.toggle("is-active", filter === "all");
    if (filter !== "all") notesLink.removeAttribute("aria-current");
    else notesLink.setAttribute("aria-current", "page");
    renderNotes();
}

notesLink.addEventListener("click", () => setFilter("all"));
filterButtons.forEach(button => button.addEventListener("click", () => setFilter(button.dataset.filter)));
searchInput.addEventListener("input", () => renderNotes());

taskForm.addEventListener("submit", event => {
    event.preventDefault();
    const title = titleInput.value.trim();
    const body = bodyInput.value.trim();
    if (!title && !body) {
        showToast("Добавь заголовок или текст заметки.");
        titleInput.focus();
        return;
    }

    const note = {
        id: globalThis.crypto?.randomUUID?.() || `note-${Date.now()}-${Math.random().toString(16).slice(2)}`,
        title,
        body,
        deadline: deadlineInput.value,
        category: "",
        done: false
    };
    notes.unshift(note);
    const saved = saveNotes();
    taskForm.reset();
    setFilter("all");
    renderNotes(note.id);
    showToast(saved ? "Заметка сохранена в этом браузере." : "Заметка добавлена, но браузер не смог её сохранить.");
    titleInput.focus();
});

notificationsButton.addEventListener("click", async () => {
    if (!("Notification" in window)) {
        showToast("Этот браузер не поддерживает уведомления.");
        return;
    }
    try {
        const permission = Notification.permission === "default" ? await Notification.requestPermission() : Notification.permission;
        if (permission !== "granted") {
            showToast("Разреши уведомления в настройках браузера.");
            return;
        }
        notificationsButton.setAttribute("aria-label", "Уведомления включены");
        showToast("Напомню о заметке в день срока, когда сайт открыт.");
        notifyDueNotes();
    } catch {
        showToast("Не удалось включить уведомления в этом браузере.");
    }
});

function notifyDueNotes() {
    if (!("Notification" in window) || Notification.permission !== "granted") return;
    const today = todayString();
    notes.filter(note => !note.done && note.deadline === today).forEach(note => {
        const noticeKey = `deadliner.notice.${note.id}.${today}`;
        try {
            if (localStorage.getItem(noticeKey)) return;
            new Notification("Срок заметки сегодня", { body: note.title || note.body, icon: "images/favicon.svg" });
            localStorage.setItem(noticeKey, "shown");
        } catch {
            showToast("Браузер не смог показать уведомление.");
        }
    });
}

window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    deferredInstallPrompt = event;
    installButton.hidden = false;
});

installButton.addEventListener("click", async () => {
    if (!deferredInstallPrompt) return;
    try {
        await deferredInstallPrompt.prompt();
    } finally {
        deferredInstallPrompt = null;
        installButton.hidden = true;
    }
});

renderNotes();
if ("Notification" in window && Notification.permission === "granted") notifyDueNotes();
if ("serviceWorker" in navigator && location.protocol !== "file:") {
    window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
}
