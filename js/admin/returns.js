
import { auth, db } from "../firebase-config.js";
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";
import {
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";

const $ = (id) => document.getElementById(id);

const tableBody = $("requestsTableBody");
const searchInput = $("requestSearch");
const statusFilter = $("statusFilter");
const modal = $("requestModal");
const detailsContainer = $("requestDetails");
const updateForm = $("requestUpdateForm");
const saveButton = $("saveRequestButton");

const STATUSES = [
  "Submitted",
  "Under Review",
  "Approved",
  "Rejected",
  "Replacement Processing",
  "Replacement Shipped",
  "Replacement Completed"
];

let requests = [];
let selectedRequest = null;
let unsubscribeRequests = null;

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function getDate(value) {
  if (!value) return null;
  if (typeof value.toDate === "function") return value.toDate();
  if (value instanceof Date) return value;
  return null;
}

function formatDate(value) {
  const date = getDate(value);
  return date
    ? date.toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
      })
    : "—";
}

function showFeedback(message, type = "error", target = "pageFeedback") {
  const element = $(target);
  if (!element) return;
  element.textContent = message;
  element.className = `returns-feedback ${type}`;
}

function updateStatistics() {
  $("totalRequests").textContent = requests.length;

  $("pendingRequests").textContent = requests.filter(
    (item) => ["Submitted", "Under Review"].includes(item.status)
  ).length;

  $("approvedRequests").textContent = requests.filter(
    (item) => item.status === "Approved"
  ).length;

  $("completedRequests").textContent = requests.filter(
    (item) => item.status === "Replacement Completed"
  ).length;
}

function getFilteredRequests() {
  const search = searchInput.value.trim().toLowerCase();
  const status = statusFilter.value;

  return requests.filter((item) => {
    const matchesStatus = status === "all" || item.status === status;

    const searchableText = [
      item.orderNumber,
      item.customerName,
      item.customerEmail,
      item.customerId,
      item.reason
    ].join(" ").toLowerCase();

    return matchesStatus && searchableText.includes(search);
  });
}

function renderRequests() {
  const filtered = getFilteredRequests();

  $("requestCountLabel").textContent =
    `${filtered.length} ${filtered.length === 1 ? "request" : "requests"}`;

  if (!filtered.length) {
    tableBody.innerHTML = `
      <tr>
        <td colspan="6" class="returns-empty-cell">
          No replacement requests found.
        </td>
      </tr>`;
    return;
  }

  tableBody.innerHTML = filtered.map((item) => `
    <tr>
      <td>
        <strong>${escapeHTML(item.orderNumber || item.orderId)}</strong>
      </td>
      <td>
        <strong>${escapeHTML(item.customerName || "Customer")}</strong>
        <small>${escapeHTML(item.customerEmail || "")}</small>
      </td>
      <td>${escapeHTML(item.reason || "—")}</td>
      <td>${escapeHTML(formatDate(item.createdAt))}</td>
      <td>
        <span class="returns-status ${statusClass(item.status)}">
          ${escapeHTML(item.status || "Submitted")}
        </span>
      </td>
      <td>
        <button type="button" class="returns-view-button"
          data-request-id="${escapeHTML(item.id)}">
          View Details
        </button>
      </td>
    </tr>
  `).join("");
}

function statusClass(status = "") {
  return status.toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function renderRequestDetails(item) {
  const items = Array.isArray(item.items) ? item.items : [];

  const productsHTML = items.length
    ? items.map((product) => `
        <div class="returns-product-line">
          <span>${escapeHTML(product.name || product.productName || "Product")}</span>
          <strong>× ${escapeHTML(product.quantity ?? 1)}</strong>
        </div>
      `).join("")
    : "<p>No item details were saved with this request.</p>";

  detailsContainer.innerHTML = `
    <div class="returns-detail-grid">
      <div><span>Order number</span><strong>${escapeHTML(item.orderNumber || item.orderId)}</strong></div>
      <div><span>Customer</span><strong>${escapeHTML(item.customerName || "—")}</strong></div>
      <div><span>Email</span><strong>${escapeHTML(item.customerEmail || "—")}</strong></div>
      <div><span>Submitted</span><strong>${escapeHTML(formatDate(item.createdAt))}</strong></div>
      <div><span>Delivered</span><strong>${escapeHTML(formatDate(item.deliveredAt))}</strong></div>
      <div><span>Order total</span><strong>₹${escapeHTML(item.totalAmount ?? "—")}</strong></div>
    </div>

    <div class="returns-detail-section">
      <h3>Purchased products</h3>
      ${productsHTML}
    </div>

    <div class="returns-detail-section">
      <h3>Reason for replacement</h3>
      <p>${escapeHTML(item.reason || "—")}</p>
    </div>

    <div class="returns-detail-section">
      <h3>Customer description</h3>
      <p class="returns-customer-description">${escapeHTML(item.description || "No description provided.")}</p>
    </div>
  `;
}

function openModal(item) {
  selectedRequest = item;
  renderRequestDetails(item);

  $("requestStatus").value = STATUSES.includes(item.status)
    ? item.status
    : "Submitted";

  $("adminNote").value = item.adminNote || "";
  showFeedback("", "", "modalFeedback");

  modal.hidden = false;
  $("closeModalButton").focus();
}

function closeModal() {
  modal.hidden = true;
  selectedRequest = null;
}

function subscribeToRequests() {
  const requestsQuery = query(
    collection(db, "return_requests"),
    orderBy("createdAt", "desc")
  );

  unsubscribeRequests = onSnapshot(
    requestsQuery,
    (snapshot) => {
      requests = snapshot.docs.map((item) => ({
        id: item.id,
        ...item.data()
      }));

      updateStatistics();
      renderRequests();
    },
    (error) => {
      console.error("Replacement requests listener:", error);
      showFeedback("Unable to load replacement requests. Check Firestore permissions.");
    }
  );
}

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    window.location.replace("login.html");
    return;
  }

  try {
    const adminRef = doc(db, "admin_users", user.uid);
    const adminSnapshot = await getDoc(adminRef);

    const adminData = adminSnapshot.exists() ? adminSnapshot.data() : null;

    if (
      !user.emailVerified ||
      !adminData ||
      adminData.active !== true ||
      adminData.role !== "admin" ||
      adminData.email !== user.email
    ) {
      await signOut(auth);
      window.location.replace("login.html");
      return;
    }

    subscribeToRequests();
  } catch (error) {
    console.error("Admin verification failed:", error);
    showFeedback("Unable to verify administrator access.");
  }
});

tableBody.addEventListener("click", (event) => {
  const button = event.target.closest("[data-request-id]");
  if (!button) return;

  const item = requests.find((request) => request.id === button.dataset.requestId);
  if (item) openModal(item);
});

searchInput.addEventListener("input", renderRequests);
statusFilter.addEventListener("change", renderRequests);

updateForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (!selectedRequest) return;

  const newStatus = $("requestStatus").value;
  const adminNote = $("adminNote").value.trim();

  if (!STATUSES.includes(newStatus)) {
    showFeedback("Please select a valid status.", "error", "modalFeedback");
    return;
  }

  saveButton.disabled = true;
  saveButton.textContent = "Saving...";

  try {
    await updateDoc(
      doc(db, "return_requests", selectedRequest.id),
      {
        status: newStatus,
        adminNote,
        updatedAt: serverTimestamp()
      }
    );

    showFeedback("Replacement request updated successfully.", "success");
    closeModal();
  } catch (error) {
    console.error("Unable to update replacement request:", error);
    showFeedback(
      "Unable to save changes. Please check your permissions and try again.",
      "error",
      "modalFeedback"
    );
  } finally {
    saveButton.disabled = false;
    saveButton.textContent = "Save Changes";
  }
});

$("closeModalButton").addEventListener("click", closeModal);

modal.addEventListener("click", (event) => {
  if (event.target === modal) closeModal();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !modal.hidden) closeModal();
});

$("logoutButton").addEventListener("click", async () => {
  try {
    if (unsubscribeRequests) unsubscribeRequests();
    await signOut(auth);
    window.location.replace("login.html");
  } catch (error) {
    console.error("Logout failed:", error);
    showFeedback("Unable to log out. Please try again.");
  }
});
