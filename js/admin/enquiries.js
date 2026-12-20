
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

const tableBody = $("enquiryTableBody");
const modal = $("enquiryModal");
const replyForm = $("enquiryReplyForm");

let enquiries = [];
let selectedEnquiry = null;
let unsubscribeEnquiries = null;

const STATUSES = ["New", "In Progress", "Responded", "Resolved"];

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;",
    '"': "&quot;", "'": "&#039;"
  })[char]);
}

function formatDate(value) {
  if (!value) return "—";
  const date = typeof value.toDate === "function"
    ? value.toDate()
    : value instanceof Date ? value : null;

  return date ? date.toLocaleString("en-IN", {
    day: "2-digit", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit"
  }) : "—";
}

function feedback(message, success = false, target = "enquiryPageFeedback") {
  const element = $(target);
  element.textContent = message;
  element.className = `enquiry-admin-feedback${success ? " success" : ""}`;
}

function statusClass(status = "") {
  return status.toLowerCase().replace(/[^a-z0-9]+/g, "-");
}

function updateStats() {
  $("enquiryTotal").textContent = enquiries.length;
  $("enquiryNew").textContent =
    enquiries.filter((item) => item.status === "New").length;
  $("enquiryProgress").textContent =
    enquiries.filter((item) => item.status === "In Progress").length;
  $("enquiryResolved").textContent =
    enquiries.filter((item) => ["Responded", "Resolved"].includes(item.status)).length;
}

function getFilteredEnquiries() {
  const search = $("enquirySearch").value.trim().toLowerCase();
  const status = $("enquiryStatusFilter").value;

  return enquiries.filter((item) => {
    const matchesStatus = status === "all" || item.status === status;
    const searchable = [
      item.name, item.email, item.phone, item.message
    ].join(" ").toLowerCase();

    return matchesStatus && searchable.includes(search);
  });
}

function renderEnquiries() {
  const filtered = getFilteredEnquiries();

  $("enquiryCount").textContent =
    `${filtered.length} ${filtered.length === 1 ? "enquiry" : "enquiries"}`;

  if (!filtered.length) {
    tableBody.innerHTML =
      '<tr><td colspan="6" class="enquiry-empty">No enquiries found.</td></tr>';
    return;
  }

  tableBody.innerHTML = filtered.map((item) => `
    <tr>
      <td><strong>${escapeHTML(item.name)}</strong>
          <small>${escapeHTML(item.email)}</small></td>
      <td>${escapeHTML(item.phone)}</td>
      <td class="enquiry-message-preview">${escapeHTML(item.message)}</td>
      <td>${escapeHTML(formatDate(item.createdAt))}</td>
      <td><span class="enquiry-status ${statusClass(item.status)}">
        ${escapeHTML(item.status || "New")}
      </span></td>
      <td><button type="button" class="enquiry-view-button"
        data-enquiry-id="${escapeHTML(item.id)}">View / Reply</button></td>
    </tr>
  `).join("");
}

function openEnquiry(item) {
  selectedEnquiry = item;

  $("enquiryDetails").innerHTML = `
    <div class="enquiry-customer-details">
      <div><span>Name</span><strong>${escapeHTML(item.name)}</strong></div>
      <div><span>Email</span><strong>${escapeHTML(item.email)}</strong></div>
      <div><span>Phone</span><strong>${escapeHTML(item.phone)}</strong></div>
      <div><span>Received</span><strong>${escapeHTML(formatDate(item.createdAt))}</strong></div>
    </div>
    <div class="enquiry-customer-message">
      <h3>Customer's Enquiry</h3>
      <p>${escapeHTML(item.message)}</p>
    </div>
    ${item.adminReply ? `
      <div class="enquiry-previous-reply">
        <h3>Previously Saved Reply</h3>
        <p>${escapeHTML(item.adminReply)}</p>
      </div>` : ""}
  `;

  $("enquiryReply").value = item.adminReply || "";
  $("enquiryAdminNote").value = item.adminNote || "";
  $("enquiryUpdateStatus").value =
    STATUSES.includes(item.status) ? item.status : "New";

  feedback("", false, "enquiryModalFeedback");
  modal.hidden = false;
  $("closeEnquiryModal").focus();
}

function closeEnquiry() {
  modal.hidden = true;
  selectedEnquiry = null;
}

async function saveEnquiry() {
  if (!selectedEnquiry) throw new Error("No enquiry selected.");

  const reply = $("enquiryReply").value.trim();
  const adminNote = $("enquiryAdminNote").value.trim();
  const status = $("enquiryUpdateStatus").value;

  if (!STATUSES.includes(status)) {
    throw new Error("Please select a valid enquiry status.");
  }

  const updateData = {
    adminReply: reply,
    adminNote,
    status,
    updatedAt: serverTimestamp()
  };

  if (reply) updateData.repliedAt = serverTimestamp();

  await updateDoc(doc(db, "contact_messages", selectedEnquiry.id), updateData);

  return { reply, email: selectedEnquiry.email, name: selectedEnquiry.name };
}

async function handleSave(event) {
  event.preventDefault();

  const button = $("saveEnquiryButton");
  button.disabled = true;
  button.textContent = "Saving...";

  try {
    await saveEnquiry();
    feedback("Reply and enquiry status saved successfully.", true);
    closeEnquiry();
  } catch (error) {
    console.error("Enquiry update failed:", error);
    feedback(error.message || "Unable to save this enquiry.",
      false, "enquiryModalFeedback");
  } finally {
    button.disabled = false;
    button.textContent = "Save Reply & Status";
  }
}

async function handleSaveAndEmail() {
  if (!selectedEnquiry) return;

  const button = $("sendEnquiryEmailButton");
  button.disabled = true;
  button.textContent = "Saving...";

  try {
    const result = await saveEnquiry();

    if (!result.reply) {
      throw new Error("Please write a reply before opening the email.");
    }

    const subject = encodeURIComponent("Reply to your ANEKYA enquiry");
    const body = encodeURIComponent(
      `Dear ${result.name},\n\n${result.reply}\n\nWarm regards,\nANEKYA`
    );
    const mailto = `mailto:${encodeURIComponent(result.email)}?subject=${subject}&body=${body}`;

    closeEnquiry();
    window.location.href = mailto;
  } catch (error) {
    console.error("Email reply preparation failed:", error);
    feedback(error.message || "Unable to prepare the email.",
      false, "enquiryModalFeedback");
  } finally {
    button.disabled = false;
    button.textContent = "Save & Open Email";
  }
}

function subscribeToEnquiries() {
  const enquiriesQuery = query(
    collection(db, "contact_messages"),
    orderBy("createdAt", "desc")
  );

  unsubscribeEnquiries = onSnapshot(enquiriesQuery, (snapshot) => {
    enquiries = snapshot.docs.map((item) => ({
      id: item.id,
      ...item.data()
    }));

    updateStats();
    renderEnquiries();

    if (selectedEnquiry) {
      const updated = enquiries.find((item) => item.id === selectedEnquiry.id);
      if (updated) selectedEnquiry = updated;
    }
  }, (error) => {
    console.error("Enquiry listener failed:", error);
    feedback("Unable to load enquiries. Check Firestore permissions.");
  });
}

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    window.location.replace("login.html");
    return;
  }

  try {
    const adminSnapshot = await getDoc(doc(db, "admin_users", user.uid));
    const admin = adminSnapshot.exists() ? adminSnapshot.data() : null;

    if (
      !user.emailVerified ||
      !admin ||
      admin.active !== true ||
      admin.role !== "admin" ||
      admin.email !== user.email
    ) {
      await signOut(auth);
      window.location.replace("login.html");
      return;
    }

    subscribeToEnquiries();
  } catch (error) {
    console.error("Admin verification failed:", error);
    feedback("Unable to verify administrator access.");
  }
});

tableBody.addEventListener("click", (event) => {
  const button = event.target.closest("[data-enquiry-id]");
  if (!button) return;

  const item = enquiries.find((enquiry) => enquiry.id === button.dataset.enquiryId);
  if (item) openEnquiry(item);
});

$("enquirySearch").addEventListener("input", renderEnquiries);
$("enquiryStatusFilter").addEventListener("change", renderEnquiries);
replyForm.addEventListener("submit", handleSave);
$("sendEnquiryEmailButton").addEventListener("click", handleSaveAndEmail);
$("closeEnquiryModal").addEventListener("click", closeEnquiry);

modal.addEventListener("click", (event) => {
  if (event.target === modal) closeEnquiry();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !modal.hidden) closeEnquiry();
});

$("logoutButton").addEventListener("click", async () => {
  try {
    if (unsubscribeEnquiries) unsubscribeEnquiries();
    await signOut(auth);
    window.location.replace("login.html");
  } catch (error) {
    console.error("Logout failed:", error);
    feedback("Unable to log out. Please try again.");
  }
});
