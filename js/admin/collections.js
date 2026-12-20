
import { auth, db } from "../firebase-config.js";

import {
    onAuthStateChanged,
    signOut
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";

import {
    collection,
    doc,
    getDoc,
    getDocs,
    addDoc,
    updateDoc,
    deleteDoc,
    onSnapshot,
    serverTimestamp,
    query,
    where,
    limit
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

const grid = document.getElementById("collectionGrid");
const modal = document.getElementById("collectionModal");
const form = document.getElementById("collectionForm");

const adminEmail = document.getElementById("adminEmail");
const logoutButton = document.getElementById("logoutButton");

const searchInput = document.getElementById("collectionSearch");
const statusFilter = document.getElementById("collectionStatusFilter");

const message = document.getElementById("collectionMessage");
const formMessage = document.getElementById("collectionFormMessage");
const saveButton = document.getElementById("saveCollectionButton");

const imageInput = document.getElementById("collectionImage");
const imagePreview = document.getElementById("collectionImagePreview");
const imagePlaceholder = document.getElementById("collectionImagePlaceholder");

const addButton = document.getElementById("addCollectionButton");

let collections = [];
let currentUser = null;
let editingId = null;
let stopCollectionsListener = null;


// UTILITIES

function escapeHTML(value = "") {
    return String(value).replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}

function showMessage(element, text) {
    element.textContent = text;
}

function validHttpUrl(value) {
    if (!value) return true;

    try {
        const url = new URL(value);
        return url.protocol === "https:" || url.protocol === "http:";
    } catch {
        return false;
    }
}


// ADMIN AUTHORIZATION

onAuthStateChanged(auth, async user => {
    if (!user) {
        window.location.replace("login.html");
        return;
    }

    try {
        if (!user.emailVerified) {
            await signOut(auth);
            window.location.replace("login.html");
            return;
        }

        const adminSnapshot = await getDoc(
            doc(db, "admin_users", user.uid)
        );

        if (!adminSnapshot.exists()) {
            await signOut(auth);
            window.location.replace("login.html");
            return;
        }

        const adminData = adminSnapshot.data();

        if (
            adminData.active !== true ||
            adminData.role !== "admin" ||
            adminData.email !== user.email
        ) {
            await signOut(auth);
            window.location.replace("login.html");
            return;
        }

        currentUser = user;
        adminEmail.textContent = user.email;

        loadCollections();

    } catch (error) {
        console.error("Admin authorization failed:", error);
        showMessage(message, "Unable to verify administrator access.");
    }
});


// REAL-TIME COLLECTION LISTENER

function loadCollections() {
    if (stopCollectionsListener) {
        stopCollectionsListener();
    }

    stopCollectionsListener = onSnapshot(
        collection(db, "collections"),
        snapshot => {
            collections = snapshot.docs.map(item => ({
                id: item.id,
                ...item.data()
            }));

            collections.sort(
                (a, b) => (Number(a.sortOrder) || 0) -
                          (Number(b.sortOrder) || 0)
            );

            renderCollections();
            updateStatistics();
        },
        error => {
            console.error("Collection loading failed:", error);
            showMessage(message, "Unable to load collections.");
        }
    );
}


// STATISTICS

function updateStatistics() {
    const active = collections.filter(
        item => item.active === true
    ).length;

    document.getElementById("totalCollections").textContent =
        collections.length;

    document.getElementById("activeCollections").textContent =
        active;

    document.getElementById("inactiveCollections").textContent =
        collections.length - active;
}


// RENDER COLLECTION CARDS

function renderCollections() {
    const search = searchInput.value.trim().toLowerCase();
    const status = statusFilter.value;

    const filtered = collections.filter(item => {
        const matchesName =
            (item.name || "").toLowerCase().includes(search);

        const matchesStatus =
            !status ||
            (status === "active" && item.active === true) ||
            (status === "inactive" && item.active !== true);

        return matchesName && matchesStatus;
    });

    if (!filtered.length) {
        grid.innerHTML = `
            <p class="empty-products">No collections found.</p>
        `;
        return;
    }

    grid.innerHTML = filtered.map(item => {
        const image = item.imageUrl && validHttpUrl(item.imageUrl)
            ? `
                <img
                    class="category-admin-image"
                    src="${escapeHTML(item.imageUrl)}"
                    alt="${escapeHTML(item.name)}"
                    loading="lazy"
                >
            `
            : `
                <div class="category-image-placeholder">
                    ANEKYA
                </div>
            `;

        return `
            <article class="category-admin-card collection-admin-card">

                ${image}

                <div class="category-admin-content">

                    <span class="collection-type-label">
                        Exclusive Collection
                    </span>

                    <h3>${escapeHTML(item.name)}</h3>

                    <p class="collection-admin-description">
                        ${escapeHTML(item.description || "No description added yet.")}
                    </p>

                    <div class="category-admin-meta">
                        <span>Display order: ${Number(item.sortOrder) || 0}</span>

                        <span class="product-status ${
                            item.active ? "active" : "inactive"
                        }">
                            ${item.active ? "Active" : "Inactive"}
                        </span>
                    </div>

                    <div class="category-admin-actions">

                        <button
                            type="button"
                            class="table-action"
                            data-edit="${escapeHTML(item.id)}">
                            Edit
                        </button>

                        <button
                            type="button"
                            class="table-action"
                            data-toggle="${escapeHTML(item.id)}">
                            ${item.active ? "Deactivate" : "Activate"}
                        </button>

                        <button
                            type="button"
                            class="table-action delete"
                            data-delete="${escapeHTML(item.id)}">
                            Delete
                        </button>

                    </div>

                </div>

            </article>
        `;
    }).join("");
}


// MODAL

function openModal(item = null) {
    form.reset();

    editingId = item?.id || null;
    formMessage.textContent = "";

    document.getElementById("collectionModalTitle").textContent =
        item ? "Edit Collection" : "Add Collection";

    document.getElementById("collectionId").value =
        item?.id || "";

    document.getElementById("collectionName").value =
        item?.name || "";

    document.getElementById("collectionDescription").value =
        item?.description || "";

    document.getElementById("collectionImage").value =
        item?.imageUrl || "";

    document.getElementById("collectionOrder").value =
        item?.sortOrder ?? (collections.length + 1);

    document.getElementById("collectionActive").value =
        String(item?.active ?? true);

    updateImagePreview();

    modal.hidden = false;
    modal.classList.add("open");

    document.getElementById("collectionName").focus();
}

function closeModal() {
    modal.classList.remove("open");
    modal.hidden = true;

    form.reset();
    editingId = null;

    imagePreview.hidden = true;
    imagePreview.src =
        "data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=";

    imagePlaceholder.hidden = false;
    formMessage.textContent = "";

    addButton.focus();
}

addButton.addEventListener("click", () => openModal());

document.getElementById("closeCollectionModal")
    .addEventListener("click", closeModal);

document.getElementById("cancelCollectionButton")
    .addEventListener("click", closeModal);

modal.addEventListener("click", event => {
    if (event.target === modal) closeModal();
});


// IMAGE PREVIEW

function updateImagePreview() {
    const url = imageInput.value.trim();

    if (!url || !validHttpUrl(url)) {
        imagePreview.hidden = true;
        imagePlaceholder.hidden = false;
        return;
    }

    imagePreview.src = url;
    imagePreview.hidden = false;
    imagePlaceholder.hidden = true;
}

imageInput.addEventListener("input", updateImagePreview);

imagePreview.addEventListener("error", () => {
    imagePreview.hidden = true;
    imagePlaceholder.hidden = false;
});


// SAVE COLLECTION

form.addEventListener("submit", async event => {
    event.preventDefault();

    if (!currentUser) {
        showMessage(formMessage, "Administrator session unavailable.");
        return;
    }

    const name = document.getElementById("collectionName")
        .value.trim();

    const description = document.getElementById("collectionDescription")
        .value.trim();

    const imageUrl = imageInput.value.trim();

    const sortOrder = Number(
        document.getElementById("collectionOrder").value
    );

    const active =
        document.getElementById("collectionActive").value === "true";

    if (!name) {
        showMessage(formMessage, "Collection name is required.");
        return;
    }

    if (!Number.isInteger(sortOrder) || sortOrder < 1) {
        showMessage(formMessage, "Enter a valid display order.");
        return;
    }

    if (!validHttpUrl(imageUrl)) {
        showMessage(formMessage, "Enter a valid HTTP or HTTPS image URL.");
        return;
    }

    const duplicate = collections.some(item =>
        item.id !== editingId &&
        (item.name || "").trim().toLowerCase() === name.toLowerCase()
    );

    if (duplicate) {
        showMessage(formMessage, "A collection with this name already exists.");
        return;
    }

    const data = {
        name,
        description,
        imageUrl,
        sortOrder,
        active,
        updatedAt: serverTimestamp()
    };

    saveButton.disabled = true;
    saveButton.textContent = "Saving...";

    try {
        if (editingId) {
            await updateDoc(
                doc(db, "collections", editingId),
                data
            );

            showMessage(message, "Collection updated successfully.");

        } else {
            await addDoc(collection(db, "collections"), {
                ...data,
                createdAt: serverTimestamp()
            });

            showMessage(message, "Collection created successfully.");
        }

        closeModal();

    } catch (error) {
        console.error("Collection save failed:", error);
        showMessage(formMessage, "Unable to save collection: " + error.message);

    } finally {
        saveButton.disabled = false;
        saveButton.textContent = "Save Collection";
    }
});


// COLLECTION ACTIONS

grid.addEventListener("click", async event => {
    const editButton = event.target.closest("[data-edit]");
    const toggleButton = event.target.closest("[data-toggle]");
    const deleteButton = event.target.closest("[data-delete]");

    if (editButton) {
        const item = collections.find(
            collectionItem => collectionItem.id === editButton.dataset.edit
        );

        if (item) openModal(item);
        return;
    }

    if (toggleButton) {
        const item = collections.find(
            collectionItem => collectionItem.id === toggleButton.dataset.toggle
        );

        if (!item) return;

        try {
            await updateDoc(
                doc(db, "collections", item.id),
                {
                    active: item.active !== true,
                    updatedAt: serverTimestamp()
                }
            );

            showMessage(message, "Collection visibility updated.");

        } catch (error) {
            console.error(error);
            showMessage(message, "Unable to update collection.");
        }

        return;
    }

    if (deleteButton) {
        const item = collections.find(
            collectionItem => collectionItem.id === deleteButton.dataset.delete
        );

        if (!item) return;

        try {
            // Prevent deletion while products reference this collection.
            const productQuery = query(
                collection(db, "products"),
                where("collectionId", "==", item.id),
                limit(1)
            );

            const productSnapshot = await getDocs(productQuery);

            if (!productSnapshot.empty) {
                showMessage(
                    message,
                    "Products are assigned to this collection. Deactivate it instead."
                );
                return;
            }

            const confirmed = window.confirm(
                `Permanently delete "${item.name}"?`
            );

            if (!confirmed) return;

            await deleteDoc(doc(db, "collections", item.id));

            showMessage(message, "Collection deleted successfully.");

        } catch (error) {
            console.error(error);
            showMessage(message, "Unable to delete collection.");
        }
    }
});


// SEARCH AND FILTER

searchInput.addEventListener("input", renderCollections);
statusFilter.addEventListener("change", renderCollections);


// LOGOUT

logoutButton.addEventListener("click", async () => {
    try {
        if (stopCollectionsListener) {
            stopCollectionsListener();
        }

        await signOut(auth);
        window.location.replace("login.html");

    } catch (error) {
        console.error(error);
        showMessage(message, "Unable to sign out.");
    }
});
