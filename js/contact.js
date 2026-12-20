
import { db } from "./firebase-config.js";
import { observeAuthState } from "./auth.js";import {
  addDoc,
  collection,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";
/* ==========================================
   CUSTOMER AUTHENTICATION GUARD
========================================== */

observeAuthState((user) => {
  if (!user) {
    window.location.replace(
      `login.html?redirect=${encodeURIComponent("contact.html")}`
    );
  }
});

// Replace these with ANEKYA's actual contact details.
const CONTACT_DETAILS = {
  instagram: "https://www.instagram.com/anekya.co/",
  email: "sneewee006@gmail.com",
  whatsapp: "918777643832"
};

document.getElementById("instagramCard").href = CONTACT_DETAILS.instagram;
document.getElementById("emailCard").href =
  `mailto:${CONTACT_DETAILS.email}`;
const whatsappMessage = encodeURIComponent(
  "Hello ANEKYA! \n\nI came across your jewellery collection and would love to know more about your products.\n\nCould you please assist me with my enquiry?\n\nThank you! "
);

document.getElementById("whatsappCard").href =
  `https://wa.me/${CONTACT_DETAILS.whatsapp}?text=${whatsappMessage}`;

const form = document.getElementById("enquiryForm");
const submitButton = document.getElementById("enquirySubmitButton");
const feedback = document.getElementById("enquiryFeedback");

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (!form.reportValidity()) return;

  const name = document.getElementById("enquiryName").value.trim();
  const phone = document.getElementById("enquiryPhone").value.trim();
  const email = document.getElementById("enquiryEmail").value.trim();
  const message = document.getElementById("enquiryMessage").value.trim();

  if (name.length < 2 || phone.length < 7 || message.length < 10) {
    feedback.textContent = "Please enter valid details in all fields.";
    feedback.className = "enquiry-feedback";
    return;
  }

  submitButton.disabled = true;
  submitButton.textContent = "Submitting...";
  feedback.textContent = "";

  try {
    await addDoc(collection(db, "contact_messages"), {
      name,
      phone,
      email,
      message,
      status: "New",
      adminReply: "",
      adminNote: "",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });

    form.reset();
    feedback.textContent =
      "Thank you! Your enquiry has been submitted successfully.";
    feedback.className = "enquiry-feedback success";
  } catch (error) {
    console.error("Enquiry submission failed:", error);
    feedback.textContent =
      "We could not submit your enquiry. Please try again or contact us directly.";
    feedback.className = "enquiry-feedback";
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = "Submit Enquiry";
  }
});
