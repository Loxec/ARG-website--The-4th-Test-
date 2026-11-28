const views = [...document.querySelectorAll(".view")];
const navLinks = [...document.querySelectorAll("[data-view]")];
const menuToggle = document.querySelector(".menu-toggle");
const themeToggle = document.querySelector(".theme-toggle");
const mainNav = document.querySelector(".main-nav");
const archiveList = document.querySelector("#archive-list");
const archiveCount = document.querySelector("#archive-count");
const searchInput = document.querySelector("#archive-search");
const filterToggle = document.querySelector("#filter-toggle");
const filterMenu = document.querySelector("#filter-options");
const filterCurrent = document.querySelector("#filter-current");
const documentDialog = document.querySelector("#document-dialog");
const passwordDialog = document.querySelector("#password-dialog");
const passwordForm = document.querySelector("#password-form");
const passwordInput = document.querySelector("#document-password");
const passwordError = document.querySelector("#password-error");
let documents = [];
let archiveGroups = [];
let pendingDocument = null;
let archiveFilter = "all";

function setTheme(theme) {
  const isDark = theme === "dark";
  document.documentElement.dataset.theme = isDark ? "dark" : "light";
  themeToggle.setAttribute("aria-pressed", String(isDark));
  themeToggle.setAttribute("aria-label", isDark ? "Passer en mode clair" : "Passer en mode sombre");
  themeToggle.querySelector(".theme-label").textContent = isDark ? "Mode clair" : "Mode sombre";
  themeToggle.querySelector(".theme-icon").textContent = isDark ? "☀" : "☾";
  document.querySelector('meta[name="theme-color"]').content = isDark ? "#171c19" : "#234342";
}

function showView(viewId) {
  const target = document.getElementById(viewId);
  if (!target || !target.classList.contains("view")) return;
  views.forEach((view) => view.classList.toggle("active", view === target));
  document.querySelectorAll(".nav-link").forEach((link) => {
    const active = link.dataset.view === viewId;
    link.classList.toggle("active", active);
    if (active) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  mainNav.classList.remove("open");
  menuToggle.setAttribute("aria-expanded", "false");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function formatDocumentTitle(filename, content) {
  return content.title || content.text[0]?.split(/\r?\n/)[0] || filename.replace(/\.json$/i, "");
}

function classificationFor(doc) {
  return doc.password ? "RESTREINT" : "PUBLIC ACCESS";
}

function formatFolderTitle(folder) {
  if (folder.toLocaleLowerCase("fr") === "iar") return "IAR";
  if (folder === "archives-discontinuees") return "Archives discontinuées";
  return folder.split("-").map((part) => part.charAt(0).toLocaleUpperCase("fr") + part.slice(1)).join("-");
}

function renderArchive(query = "") {
  const normalizedQuery = query.trim().toLocaleLowerCase("fr");
  const filtered = documents.filter((doc) => {
    const access = doc.password ? "private" : "public";
    if (archiveFilter !== "all" && access !== archiveFilter) return false;
    const haystack = `${doc.title} ${doc.reference} ${doc.category} ${doc.note} ${doc.text.join(" ")}`.toLocaleLowerCase("fr");
    return haystack.includes(normalizedQuery);
  });
  archiveCount.textContent = `${String(filtered.length).padStart(2, "0")} DOCUMENT${filtered.length > 1 ? "S" : ""} DISPONIBLE${filtered.length > 1 ? "S" : ""}`;
  archiveList.replaceChildren();

  if (filtered.length === 0 && (normalizedQuery || archiveFilter !== "all")) {
    const empty = document.createElement("div");
    empty.className = "archive-empty";
    empty.textContent = "Aucun document ne correspond à cette recherche.";
    archiveList.append(empty);
    return;
  }

  const groupedDocuments = new Map(archiveGroups.map((group) => [
    group.folder,
    { title: group.title, documents: [] }
  ]));
  filtered.forEach((doc) => {
    groupedDocuments.get(doc.folder).documents.push(doc);
  });

  groupedDocuments.forEach((group) => {
    if (group.documents.length === 0 && (normalizedQuery || archiveFilter !== "all")) return;
    const section = document.createElement("section");
    section.className = "archive-group";
    const heading = document.createElement("h2");
    heading.className = "archive-group-title";
    heading.textContent = group.title;
    const groupCount = document.createElement("span");
    groupCount.className = "archive-group-count";
    groupCount.textContent = `${group.documents.length} DOCUMENT${group.documents.length > 1 ? "S" : ""}`;
    section.append(heading, groupCount);

    if (group.documents.length === 0) {
      const empty = document.createElement("div");
      empty.className = "archive-empty";
      empty.textContent = "Aucun document dans ce dossier.";
      section.append(empty);
    }

    group.documents.forEach((doc) => {
      const row = document.createElement("article");
      row.className = "archive-row";
      const titleWrap = document.createElement("div");
      titleWrap.className = "archive-title-wrap";
      const reference = document.createElement("span");
      reference.className = "archive-ref";
      reference.textContent = doc.reference;
      const title = document.createElement("span");
      title.className = "archive-title";
      title.textContent = doc.title;
      titleWrap.append(reference, title);

      const category = document.createElement("span");
      category.className = "archive-category";
      category.textContent = doc.category;
      const classification = document.createElement("span");
      classification.className = `classification-pill${doc.password ? " restricted" : ""}`;
      const indicator = document.createElement("i");
      classification.append(indicator, document.createTextNode(classificationFor(doc)));
      const openButton = document.createElement("button");
      openButton.className = "archive-open";
      openButton.type = "button";
      openButton.textContent = "OUVRIR ↗";
      openButton.addEventListener("click", () => requestDocument(doc));
      row.append(titleWrap, category, classification, openButton);
      section.append(row);
    });
    archiveList.append(section);
  });
}

async function loadArchives() {
  try {
    const response = await fetch("docs/index.json");
    if (!response.ok) throw new Error(`Impossible de charger docs/index.json (${response.status}).`);
    const manifest = await response.json();
    const folders = manifest && typeof manifest === "object" && !Array.isArray(manifest) ? Object.entries(manifest) : [];
    if (folders.length === 0 || folders.some(([folder, filenames]) =>
      !/^[a-z0-9][a-z0-9-]*$/.test(folder) || !Array.isArray(filenames) ||
      filenames.some((name) => typeof name !== "string" || !/^[\w.-]+\.json$/i.test(name)))) {
      throw new Error("Le manifeste doit associer chaque nom de dossier à une liste de fichiers JSON.");
    }

    const loadedGroups = await Promise.all(folders.map(async ([folder, filenames]) => {
      const folderTitle = formatFolderTitle(folder);
      const folderDocuments = await Promise.all(filenames.map(async (filename) => {
        const docResponse = await fetch(`docs/${encodeURIComponent(folder)}/${encodeURIComponent(filename)}`);
        const path = `docs/${folder}/${filename}`;
        if (!docResponse.ok) throw new Error(`Impossible de charger ${path} (${docResponse.status}).`);
        const content = await docResponse.json();
        if (!content || typeof content.password !== "string" || !Array.isArray(content.text) || content.text.some((line) => typeof line !== "string")) {
          throw new Error(`Format invalide dans ${path} : les champs "password" (texte) et "text" (liste de textes) sont requis.`);
        }
        if (content.note !== undefined && typeof content.note !== "string") {
          throw new Error(`Format invalide dans ${path} : le champ facultatif "note" doit être du texte.`);
        }
        if (content.placeholder !== undefined && typeof content.placeholder !== "string") {
          throw new Error(`Format invalide dans ${path} : le champ facultatif "placeholder" doit être du texte.`);
        }
        const name = filename.replace(/\.json$/i, "");
        return {
          filename,
          folder,
          folderTitle,
          title: formatDocumentTitle(filename, content),
          reference: content.reference || name,
          category: content.category || folderTitle,
          classification: content.classification || (content.password ? "CONFIDENTIEL" : "PUBLIC ACCESS"),
          password: content.password,
          placeholder: content.placeholder || "",
          note: content.note || "",
          text: content.text
        };
      }));
      folderDocuments.sort((a, b) => {
        if (Boolean(a.password) !== Boolean(b.password)) return a.password ? 1 : -1;
        return a.reference.localeCompare(b.reference, "fr");
      });
      return { folder, title: folderTitle, documents: folderDocuments };
    }));

    archiveGroups = loadedGroups;
    documents = loadedGroups.flatMap((group) => group.documents);
    renderArchive(searchInput.value);
  } catch (error) {
    archiveCount.textContent = "ERREUR DE CHARGEMENT";
    archiveList.replaceChildren();
    const message = document.createElement("div");
    message.className = "archive-empty";
    message.textContent = `${error.message} Ouvrez le site avec un serveur local plutôt qu’en fichier direct.`;
    archiveList.append(message);
    console.error(error);
  }
}

function requestDocument(doc) {
  if (doc.password) {
    pendingDocument = doc;
    passwordInput.value = "";
    passwordInput.placeholder = doc.placeholder || "Mot de passe du document";
    passwordError.textContent = "";
    passwordDialog.showModal();
    passwordInput.focus();
    return;
  }
  openDocument(doc);
}

function openDocument(doc) {
  document.querySelector("#document-title").textContent = doc.title;
  document.querySelector("#document-reference").textContent = doc.reference;
  const badge = document.querySelector("#document-classification");
  badge.className = `classification-pill${doc.password ? " restricted" : ""}`;
  badge.replaceChildren();
  const indicator = document.createElement("i");
  badge.append(indicator, document.createTextNode(doc.classification));
  const note = document.querySelector("#document-note");
  note.hidden = !doc.note;
  note.textContent = doc.note;
  const text = document.querySelector("#document-text");
  text.replaceChildren();
  doc.text.forEach((paragraph) => {
    const p = document.createElement("p");
    p.textContent = paragraph;
    text.append(p);
  });
  documentDialog.showModal();
}

navLinks.forEach((link) => {
  link.addEventListener("click", (event) => {
    const viewId = link.dataset.view;
    if (!viewId) return;
    event.preventDefault();
    if (window.location.hash !== `#${viewId}`) window.history.pushState(null, "", `#${viewId}`);
    showView(viewId);
  });
});

window.addEventListener("popstate", () => showView(window.location.hash.slice(1) || "accueil"));
menuToggle.addEventListener("click", () => {
  const open = mainNav.classList.toggle("open");
  menuToggle.setAttribute("aria-expanded", String(open));
});
setTheme(localStorage.getItem("iar-theme") === "light" ? "light" : "dark");
themeToggle.addEventListener("click", () => {
  const theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  setTheme(theme);
  localStorage.setItem("iar-theme", theme);
});
filterToggle.addEventListener("click", () => {
  const expanded = filterToggle.getAttribute("aria-expanded") === "true";
  filterToggle.setAttribute("aria-expanded", String(!expanded));
  filterMenu.hidden = expanded;
});
filterMenu.querySelectorAll("[data-access]").forEach((option) => {
  option.addEventListener("click", () => {
    archiveFilter = option.dataset.access;
    filterMenu.querySelectorAll(".filter-option").forEach((item) => {
      item.classList.toggle("active", item === option);
    });
    filterCurrent.textContent = option.dataset.access === "all" ? "Tout" : option.dataset.access === "public" ? "Public" : "Privé";
    filterMenu.hidden = true;
    filterToggle.setAttribute("aria-expanded", "false");
    renderArchive(searchInput.value);
  });
});
document.addEventListener("click", (event) => {
  if (!event.target.closest(".filter-wrap")) {
    filterMenu.hidden = true;
    filterToggle.setAttribute("aria-expanded", "false");
  }
});
searchInput.addEventListener("input", () => renderArchive(searchInput.value));
document.querySelector(".dialog-close").addEventListener("click", () => documentDialog.close());

passwordForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!pendingDocument) return;
  if (passwordInput.value !== pendingDocument.password) {
    passwordError.textContent = "Mot de passe incorrect. Vérifiez votre autorisation.";
    passwordInput.select();
    return;
  }
  const doc = pendingDocument;
  pendingDocument = null;
  passwordDialog.close();
  openDocument(doc);
});

document.querySelector(".password-close").addEventListener("click", () => {
  passwordDialog.close();
  pendingDocument = null;
  passwordError.textContent = "";
});

document.addEventListener("keydown", (event) => {
  if (event.key === "/" && !["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) {
    event.preventDefault();
    showView("archives");
    searchInput.focus();
  }
  if (event.key === "Escape" && passwordDialog.open) {
    pendingDocument = null;
    passwordError.textContent = "";
  }
  if (event.key === "Escape" && filterToggle.getAttribute("aria-expanded") === "true") {
    filterMenu.hidden = true;
    filterToggle.setAttribute("aria-expanded", "false");
    filterToggle.focus();
  }
});

showView(window.location.hash.slice(1) || "accueil");
loadArchives();
