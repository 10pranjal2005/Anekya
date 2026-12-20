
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

const grid = document.getElementById("categoryGrid");
const modal = document.getElementById("categoryModal");
const form = document.getElementById("categoryForm");

const adminEmail = document.getElementById("adminEmail");
const logoutButton = document.getElementById("logoutButton");

const searchInput = document.getElementById("categorySearch");
const statusFilter = document.getElementById("categoryStatusFilter");

const message = document.getElementById("categoryMessage");
const formMessage = document.getElementById("categoryFormMessage");
const saveButton = document.getElementById("saveCategoryButton");

const imageInput = document.getElementById("categoryImage");
const imagePreview = document.getElementById("categoryImagePreview");
const imagePlaceholder = document.getElementById("categoryImagePlaceholder");

const addButton = document.getElementById("addCategoryButton");

let categories = [];
let currentUser = null;
let editingId = null;
let stopCategoriesListener = null;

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

        loadCategories();

    } catch (error) {
        console.error("Admin authorization failed:", error);
        showMessage(message, "Unable to verify administrator access.");
    }
});


// REAL-TIME CATEGORY LISTENER

function loadCategories() {
    if (stopCategoriesListener) {
        stopCategoriesListener();
    }

    stopCategoriesListener = onSnapshot(
        collection(db, "categories"),
        snapshot => {
            categories = snapshot.docs.map(item => ({
                id: item.id,
                ...item.data()
            }));

            categories.sort(
                (a, b) => (Number(a.sortOrder) || 0) -
                          (Number(b.sortOrder) || 0)
            );

            renderCategories();
            updateStatistics();
        },
        error => {
            console.error("Category loading failed:", error);
            showMessage(message, "Unable to load categories.");
        }
    );
}


// STATISTICS

function updateStatistics() {
    const active = categories.filter(item => item.active === true).length;

    document.getElementById("totalCategories").textContent =
        categories.length;

    document.getElementById("activeCategories").textContent =
        active;

    document.getElementById("inactiveCategories").textContent =
        categories.length - active;
}


// CATEGORY DISPLAY

function renderCategories() {
    const search = searchInput.value.trim().toLowerCase();
    const status = statusFilter.value;

    const filtered = categories.filter(category => {
        const matchesName = (category.name || "")
            .toLowerCase()
            .includes(search);

        const matchesStatus =
            !status ||
            (status === "active" && category.active === true) ||
            (status === "inactive" && category.active !== true);

        return matchesName && matchesStatus;
    });

    if (!filtered.length) {
        grid.innerHTML = `
            <p class="empty-products">
                No categories found.
            </p>
        `;
        return;
    }

    grid.innerHTML = filtered.map(category => {
        const image = validHttpUrl(category.imageUrl)
            && category.imageUrl
            ? `
                <img
                    class="category-admin-image"
                    src="${escapeHTML(category.imageUrl)}"
                    alt="${escapeHTML(category.name)}"
                    loading="lazy"
                >
            `
            : `
                <div class="category-image-placeholder">
                    ANEKYA
                </div>
            `;

        return `
            <article class="category-admin-card">

                ${image}

                <div class="category-admin-content">

                    <h3>${escapeHTML(category.name)}</h3>

                    <div class="category-admin-meta">
                        <span>Display order: ${Number(category.sortOrder) || 0}</span>

                        <span class="product-status ${
                            category.active ? "active" : "inactive"
                        }">
                            ${category.active ? "Active" : "Inactive"}
                        </span>
                    </div>

                    <div class="category-admin-actions">

                        <button
                            type="button"
                            class="table-action"
                            data-edit="${escapeHTML(category.id)}">
                            Edit
                        </button>

                        <button
                            type="button"
                            class="table-action"
                            data-toggle="${escapeHTML(category.id)}">
                            ${category.active ? "Deactivate" : "Activate"}
                        </button>

                        <button
                            type="button"
                            class="table-action delete"
                            data-delete="${escapeHTML(category.id)}">
                            Delete
                        </button>

                    </div>
                </div>
            </article>
        `;
    }).join("");
}


// MODAL

function openModal(category = null) {
    form.reset();

    editingId = category?.id || null;
    formMessage.textContent = "";

    document.getElementById("categoryModalTitle").textContent =
        category ? "Edit Category" : "Add Category";

    document.getElementById("categoryId").value =
        category?.id || "";

    document.getElementById("categoryName").value =
        category?.name || "";

    document.getElementById("categoryImage").value =
        category?.imageUrl || "";

    document.getElementById("categoryOrder").value =
        category?.sortOrder ?? (categories.length + 1);

    document.getElementById("categoryActive").value =
        String(category?.active ?? true);

    updateImagePreview();

    modal.hidden = false;
    modal.classList.add("open");

    document.getElementById("categoryName").focus();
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

document.getElementById("closeCategoryModal")
    .addEventListener("click", closeModal);

document.getElementById("cancelCategoryButton")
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


// SAVE CATEGORY

form.addEventListener("submit", async event => {
    event.preventDefault();

    if (!currentUser) {
        showMessage(formMessage, "Administrator session unavailable.");
        return;
    }

    const name = document.getElementById("categoryName")
        .value.trim();

    const imageUrl = imageInput.value.trim();

    const sortOrder = Number(
        document.getElementById("categoryOrder").value
    );

    const active =
        document.getElementById("categoryActive").value === "true";

    if (!name) {
        showMessage(formMessage, "Category name is required.");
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

    const duplicate = categories.some(category =>
        category.id !== editingId &&
        (category.name || "").trim().toLowerCase() === name.toLowerCase()
    );

    if (duplicate) {
        showMessage(formMessage, "A category with this name already exists.");
        return;
    }

    const categoryData = {
        name,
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
                doc(db, "categories", editingId),
                categoryData
            );

            showMessage(message, "Category updated successfully.");

        } else {
            await addDoc(collection(db, "categories"), {
                ...categoryData,
                createdAt: serverTimestamp()
            });

            showMessage(message, "Category created successfully.");
        }

        closeModal();

    } catch (error) {
        console.error("Category save failed:", error);
        showMessage(formMessage, "Unable to save category: " + error.message);

    } finally {
        saveButton.disabled = false;
        saveButton.textContent = "Save Category";
    }
});


// CATEGORY ACTIONS

grid.addEventListener("click", async event => {
    const editButton = event.target.closest("[data-edit]");
    const toggleButton = event.target.closest("[data-toggle]");
    const deleteButton = event.target.closest("[data-delete]");

    if (editButton) {
        const category = categories.find(
            item => item.id === editButton.dataset.edit
        );

        if (category) openModal(category);
        return;
    }

    if (toggleButton) {
        const category = categories.find(
            item => item.id === toggleButton.dataset.toggle
        );

        if (!category) return;

        try {
            await updateDoc(
                doc(db, "categories", category.id),
                {
                    active: category.active !== true,
                    updatedAt: serverTimestamp()
                }
            );

            showMessage(message, "Category visibility updated.");

        } catch (error) {
            console.error(error);
            showMessage(message, "Unable to update category visibility.");
        }

        return;
    }

    if (deleteButton) {
        const category = categories.find(
            item => item.id === deleteButton.dataset.delete
        );

        if (!category) return;

        try {
            // Do not delete a category currently used by products.
            const productQuery = query(
                collection(db, "products"),
                where("categoryId", "==", category.id),
                limit(1)
            );

            const productSnapshot = await getDocs(productQuery);

            if (!productSnapshot.empty) {
                showMessage(
                    message,
                    "This category is assigned to products. Deactivate it instead of deleting it."
                );
                return;
            }

            const confirmed = window.confirm(
                `Permanently delete "${category.name}"?`
            );

            if (!confirmed) return;

            await deleteDoc(doc(db, "categories", category.id));

            showMessage(message, "Category deleted successfully.");

        } catch (error) {
            console.error(error);
            showMessage(message, "Unable to delete category.");
        }
    }
});


// SEARCH AND FILTER

searchInput.addEventListener("input", renderCategories);
statusFilter.addEventListener("change", renderCategories);


// LOGOUT

logoutButton.addEventListener("click", async () => {
    try {
        if (stopCategoriesListener) {
            stopCategoriesListener();
        }

        await signOut(auth);
        window.location.replace("login.html");

    } catch (error) {
        console.error(error);
        showMessage(message, "Unable to sign out.");
    }
});
