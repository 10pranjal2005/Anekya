
import { auth, db } from "../firebase-config.js";

import {
    onAuthStateChanged,
    signOut
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";

import {
    collection,
    doc,
    getDoc,
    addDoc,
    updateDoc,
    deleteDoc,
    onSnapshot,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";


/* ==========================================
   DOM ELEMENTS
========================================== */

const adminEmail = document.getElementById("adminEmail");
const logoutButton = document.getElementById("logoutButton");

const modal = document.getElementById("productModal");
const form = document.getElementById("productForm");
const tableBody = document.getElementById("productsTableBody");

const addButton = document.getElementById("addProductButton");
const closeButton = document.getElementById("closeProductModal");
const cancelButton = document.getElementById("cancelProductButton");

const searchInput = document.getElementById("productSearch");
const categoryFilter = document.getElementById("categoryFilter");
const collectionFilter = document.getElementById("collectionFilter");

const categorySelect = document.getElementById("productCategory");
const collectionSelect = document.getElementById("productCollection");

const productMessage = document.getElementById("productMessage");
const formMessage = document.getElementById("productFormMessage");
const saveButton = document.getElementById("saveProductButton");

const imageInput = document.getElementById("productImage");
const imagePreview = document.getElementById("productImagePreview");
const imagePlaceholder = document.getElementById("imagePreviewPlaceholder");


/* ==========================================
   APPLICATION STATE
========================================== */

let currentUser = null;

let categories = [];
let collections = [];
let products = [];

let editingProductId = null;

let stopProductsListener = null;
let stopCategoriesListener = null;
let stopCollectionsListener = null;


/* ==========================================
   UTILITIES
========================================== */

function escapeHTML(value = "") {

    return String(value).replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[character]);

}

function showMessage(element, message) {
    element.textContent = message;
}

function getDisplayOrder(item) {

    const value = Number(item.displayOrder ?? item.sortOrder ?? 0);

    return Number.isFinite(value) ? value : 0;

}


/* ==========================================
   ADMIN AUTHORIZATION
========================================== */

onAuthStateChanged(auth, async (user) => {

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
        loadCollections();
        loadProducts();

    } catch (error) {

        console.error("Admin verification failed:", error);

        showMessage(
            productMessage,
            "Unable to verify administrator access."
        );

    }

});


/* ==========================================
   LOAD CATEGORIES
========================================== */

function loadCategories() {

    if (stopCategoriesListener) {
        stopCategoriesListener();
    }

    stopCategoriesListener = onSnapshot(
        collection(db, "categories"),

        snapshot => {

            categories = snapshot.docs
                .map(item => ({
                    id: item.id,
                    ...item.data()
                }))
                .filter(item => item.active !== false)
                .sort((a, b) => getDisplayOrder(a) - getDisplayOrder(b));

            renderCategoryOptions();
            renderProducts();

        },

        error => {

            console.error("Category loading error:", error);

            showMessage(
                productMessage,
                "Unable to load categories."
            );

        }
    );

}


function renderCategoryOptions() {

    const selectedCategory = categoryFilter.value;
    const selectedFormCategory = categorySelect.value;

    const options = categories.map(category => `
        <option value="${escapeHTML(category.id)}">
            ${escapeHTML(category.name)}
        </option>
    `).join("");

    categorySelect.innerHTML = `
        <option value="">Select category</option>
        ${options}
    `;

    categoryFilter.innerHTML = `
        <option value="">All Categories</option>
        ${options}
    `;

    if (categories.some(item => item.id === selectedCategory)) {
        categoryFilter.value = selectedCategory;
    }

    if (categories.some(item => item.id === selectedFormCategory)) {
        categorySelect.value = selectedFormCategory;
    }

}


/* ==========================================
   LOAD COLLECTIONS
========================================== */

function loadCollections() {

    if (stopCollectionsListener) {
        stopCollectionsListener();
    }

    stopCollectionsListener = onSnapshot(
        collection(db, "collections"),

        snapshot => {

            collections = snapshot.docs
                .map(item => ({
                    id: item.id,
                    ...item.data()
                }))
                .filter(item => item.active !== false)
                .sort((a, b) => getDisplayOrder(a) - getDisplayOrder(b));

            renderCollectionOptions();
            renderProducts();

        },

        error => {

            console.error("Collection loading error:", error);

            showMessage(
                productMessage,
                "Unable to load exclusive collections."
            );

        }
    );

}


/* ==========================================
   COLLECTION DROPDOWNS

   NONE = CATEGORY ONLY
========================================== */

function renderCollectionOptions() {

    const selectedFilter = collectionFilter.value;
    const selectedFormCollection = collectionSelect.value;

    const options = collections.map(item => `
        <option value="${escapeHTML(item.id)}">
            ${escapeHTML(item.name)}
        </option>
    `).join("");

    // Product form: empty value means no collection.
    collectionSelect.innerHTML = `
        <option value="">None — Category Only</option>
        ${options}
    `;

    // Table filter.
    collectionFilter.innerHTML = `
        <option value="">All Collections</option>
        <option value="__none__">None — Category Only</option>
        ${options}
    `;

    if (
        selectedFilter === "__none__" ||
        collections.some(item => item.id === selectedFilter)
    ) {
        collectionFilter.value = selectedFilter;
    }

    if (collections.some(item => item.id === selectedFormCollection)) {
        collectionSelect.value = selectedFormCollection;
    } else {
        collectionSelect.value = "";
    }

}


/* ==========================================
   LOAD PRODUCTS IN REAL TIME
========================================== */

function loadProducts() {

    if (stopProductsListener) {
        stopProductsListener();
    }

    stopProductsListener = onSnapshot(
        collection(db, "products"),

        snapshot => {

            products = snapshot.docs.map(item => ({
                id: item.id,
                ...item.data()
            }));

            products.sort((a, b) =>
                (b.updatedAt?.toMillis?.() || 0) -
                (a.updatedAt?.toMillis?.() || 0)
            );

            renderProducts();
            updateStatistics();

        },

        error => {

            console.error("Product loading error:", error);

            showMessage(
                productMessage,
                "Unable to load products. Check Firestore rules."
            );

        }
    );

}


/* ==========================================
   PRODUCT STATISTICS
========================================== */

function updateStatistics() {

    document.getElementById("totalProducts").textContent =
        products.length;

    document.getElementById("activeProducts").textContent =
        products.filter(product => product.active === true).length;

    document.getElementById("outOfStockProducts").textContent =
        products.filter(product => Number(product.stock) === 0).length;

}


/* ==========================================
   RENDER PRODUCT TABLE
========================================== */

function renderProducts() {

    const search = searchInput.value.trim().toLowerCase();

    const selectedCategory = categoryFilter.value;
    const selectedCollection = collectionFilter.value;

    const filtered = products.filter(product => {

        const matchesName =
            (product.name || "").toLowerCase().includes(search);

        const matchesCategory =
            !selectedCategory ||
            product.categoryId === selectedCategory;

        let matchesCollection = true;

        if (selectedCollection === "__none__") {

            matchesCollection = !product.collectionId;

        } else if (selectedCollection) {

            matchesCollection =
                product.collectionId === selectedCollection;

        }

        return matchesName && matchesCategory && matchesCollection;

    });

    if (!filtered.length) {

        tableBody.innerHTML = `
            <tr>
                <td colspan="8" class="empty-products">
                    No products found.
                </td>
            </tr>
        `;

        return;

    }

    tableBody.innerHTML = filtered.map(product => {

        const categoryName =
            categories.find(item => item.id === product.categoryId)?.name ||
            product.categoryName ||
            "Unassigned";

        const collectionName =
            collections.find(item => item.id === product.collectionId)?.name ||
            product.collectionName ||
            "None — Category Only";

        const image = product.imageUrl
            ? `
                <img
                    src="${escapeHTML(product.imageUrl)}"
                    alt="${escapeHTML(product.name)}"
                    loading="lazy"
                    onerror="this.style.display='none'"
                >
            `
            : '<div class="product-placeholder">ANEKYA</div>';

        const stock = Number(product.stock) || 0;

        return `
            <tr>

                <td>
                    <div class="product-info">
                        ${image}

                        <div>
                            <div class="product-name">
                                ${escapeHTML(product.name)}
                            </div>

                            <div class="product-description-small">
                                ${escapeHTML(product.description || "")}
                            </div>
                        </div>
                    </div>
                </td>

                <td>${escapeHTML(categoryName)}</td>

                <td>${escapeHTML(collectionName)}</td>

                <td>
                    ₹${Number(product.marketPrice || 0).toFixed(2)}
                </td>

                <td>
                    <strong>
                        ₹${Number(product.sellingPrice || 0).toFixed(2)}
                    </strong>
                </td>

                <td>
                    <span class="stock-badge ${stock > 0 ? "available" : "empty"}">
                        ${stock > 0 ? stock + " available" : "Out of stock"}
                    </span>
                </td>

                <td>
                    <span class="product-status ${product.active ? "active" : "inactive"}">
                        ${product.active ? "Active" : "Inactive"}
                    </span>
                </td>

                <td>
                    <div class="table-actions">

                        <button
                            type="button"
                            class="table-action"
                            data-edit="${escapeHTML(product.id)}">
                            Edit
                        </button>

                        <button
                            type="button"
                            class="table-action delete"
                            data-delete="${escapeHTML(product.id)}">
                            Delete
                        </button>

                    </div>
                </td>

            </tr>
        `;

    }).join("");

}


/* ==========================================
   OPEN PRODUCT MODAL
========================================== */

function openModal(product = null) {

    form.reset();

    editingProductId = product?.id || null;

    formMessage.textContent = "";

    document.getElementById("productModalTitle").textContent =
        product ? "Edit Product" : "Add New Product";

    document.getElementById("productId").value =
        product?.id || "";

    document.getElementById("productName").value =
        product?.name || "";

    document.getElementById("productDescription").value =
        product?.description || "";

    categorySelect.value =
        product?.categoryId || "";

    // Existing products with no collection remain set to None.
    collectionSelect.value =
        product?.collectionId || "";

    imageInput.value =
        product?.imageUrl || "";

    document.getElementById("marketPrice").value =
        product?.marketPrice ?? "";

    document.getElementById("sellingPrice").value =
        product?.sellingPrice ?? "";

    document.getElementById("productStock").value =
        product?.stock ?? 0;

    document.getElementById("productStatus").value =
        String(product?.active ?? true);

    updateImagePreview();

    modal.hidden = false;
    modal.classList.add("open");

    document.getElementById("productName").focus();

}


function closeModal() {

    modal.classList.remove("open");
    modal.hidden = true;

    form.reset();

    editingProductId = null;

    imagePreview.hidden = true;

    imagePreview.src =
        "data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=";

    imagePlaceholder.hidden = false;

    formMessage.textContent = "";

    addButton.focus();

}


addButton.addEventListener("click", () => openModal());

closeButton.addEventListener("click", closeModal);
cancelButton.addEventListener("click", closeModal);

modal.addEventListener("click", event => {

    if (event.target === modal) {
        closeModal();
    }

});


/* ==========================================
   IMAGE PREVIEW
========================================== */

function updateImagePreview() {

    const url = imageInput.value.trim();

    if (!url) {

        imagePreview.hidden = true;
        imagePreview.removeAttribute("src");

        imagePlaceholder.hidden = false;

        return;

    }

    try {

        const parsed = new URL(url);

        if (!["https:", "http:"].includes(parsed.protocol)) {
            throw new Error("Invalid image URL");
        }

        imagePreview.src = parsed.href;
        imagePreview.hidden = false;

        imagePlaceholder.hidden = true;

    } catch {

        imagePreview.hidden = true;
        imagePlaceholder.hidden = false;

    }

}


imageInput.addEventListener("input", updateImagePreview);

imagePreview.addEventListener("error", () => {

    imagePreview.hidden = true;
    imagePlaceholder.hidden = false;

});


/* ==========================================
   SAVE PRODUCT
========================================== */

form.addEventListener("submit", async event => {

    event.preventDefault();

    if (!currentUser) {

        showMessage(
            formMessage,
            "Administrator session not available."
        );

        return;

    }

    const name =
        document.getElementById("productName").value.trim();

    const description =
        document.getElementById("productDescription").value.trim();

    const categoryId = categorySelect.value;

    const category = categories.find(
        item => item.id === categoryId
    );

    // Empty collection ID means None.
    const collectionId = collectionSelect.value;

    const selectedCollection = collectionId
        ? collections.find(item => item.id === collectionId)
        : null;

    const imageUrl = imageInput.value.trim();

    const marketPrice = Number(
        document.getElementById("marketPrice").value
    );

    const sellingPrice = Number(
        document.getElementById("sellingPrice").value
    );

    const stock = Number(
        document.getElementById("productStock").value
    );

    const active =
        document.getElementById("productStatus").value === "true";


    /* VALIDATION */

    if (!name || !description || !category) {

        showMessage(
            formMessage,
            "Please complete all required fields."
        );

        return;

    }

    if (collectionId && !selectedCollection) {

        showMessage(
            formMessage,
            "Please select a valid active collection."
        );

        return;

    }

    if (
        !Number.isFinite(marketPrice) ||
        !Number.isFinite(sellingPrice) ||
        marketPrice < 0 ||
        sellingPrice < 0
    ) {

        showMessage(
            formMessage,
            "Enter valid product prices."
        );

        return;

    }

    if (!Number.isInteger(stock) || stock < 0) {

        showMessage(
            formMessage,
            "Stock must be a whole number of zero or more."
        );

        return;

    }

    if (imageUrl) {

        try {

            const parsed = new URL(imageUrl);

            if (!["https:", "http:"].includes(parsed.protocol)) {
                throw new Error("Invalid URL");
            }

        } catch {

            showMessage(
                formMessage,
                "Please enter a valid image URL."
            );

            return;

        }

    }


    /* FIRESTORE DATA */

    const productData = {

        name,
        description,

        categoryId,
        categoryName: category.name,

        // Optional collection assignment.
        // Empty values mean category-only product.
        collectionId: selectedCollection?.id || "",
        collectionName: selectedCollection?.name || "",

        imageUrl,

        marketPrice,
        sellingPrice,

        stock,
        active,

        updatedAt: serverTimestamp()

    };


    saveButton.disabled = true;
    saveButton.textContent = "Saving...";

    try {

        if (editingProductId) {

            await updateDoc(
                doc(db, "products", editingProductId),
                productData
            );

            showMessage(
                productMessage,
                "Product updated successfully."
            );

        } else {

            await addDoc(
                collection(db, "products"),
                {
                    ...productData,
                    createdAt: serverTimestamp()
                }
            );

            showMessage(
                productMessage,
                "Product added successfully."
            );

        }

        closeModal();

    } catch (error) {

        console.error("Product save failed:", error);

        showMessage(
            formMessage,
            "Unable to save product: " + error.message
        );

    } finally {

        saveButton.disabled = false;
        saveButton.textContent = "Save Product";

    }

});


/* ==========================================
   EDIT AND DELETE ACTIONS
========================================== */

tableBody.addEventListener("click", async event => {

    const editButton = event.target.closest("[data-edit]");
    const deleteButton = event.target.closest("[data-delete]");

    if (editButton) {

        const product = products.find(
            item => item.id === editButton.dataset.edit
        );

        if (product) {
            openModal(product);
        }

    }

    if (deleteButton) {

        const id = deleteButton.dataset.delete;

        const product = products.find(
            item => item.id === id
        );

        if (!product) return;

        const confirmed = window.confirm(
            `Delete "${product.name}" permanently?`
        );

        if (!confirmed) return;

        try {

            await deleteDoc(
                doc(db, "products", id)
            );

            showMessage(
                productMessage,
                "Product deleted successfully."
            );

        } catch (error) {

            console.error("Product deletion failed:", error);

            showMessage(
                productMessage,
                "Unable to delete product."
            );

        }

    }

});


/* ==========================================
   SEARCH AND FILTERS
========================================== */

searchInput.addEventListener("input", renderProducts);

categoryFilter.addEventListener("change", renderProducts);

collectionFilter.addEventListener("change", renderProducts);


/* ==========================================
   LOGOUT
========================================== */

logoutButton.addEventListener("click", async () => {

    try {

        stopProductsListener?.();
        stopCategoriesListener?.();
        stopCollectionsListener?.();

        await signOut(auth);

        window.location.replace("login.html");

    } catch (error) {

        console.error("Logout failed:", error);

        showMessage(
            productMessage,
            "Unable to sign out."
        );

    }

});
