
const { initializeApp, cert } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");

const keyPath =
  "D:/Pranjal/Apps/firebase-credentials/anekya-474d5-firebase-adminsdk-fbsvc-5e98c7a698.json";

const serviceAccount = require(keyPath);

const app = initializeApp({
  credential: cert(serviceAccount),
});

const auth = getAuth(app);

const emails = [
  "pranjalkundu2005@gmail.com",
  "sarruprajapati01@gmail.com",
  "snehadav2006@gmail.com",
];

async function main() {
  try {
    for (const email of emails) {
      const user = await auth.getUserByEmail(email);

      if (user.emailVerified) {
        console.log(`Already verified: ${email}`);
        continue;
      }

      const link = await auth.generateEmailVerificationLink(email);

      console.log(`\nVerification link for ${email}:\n${link}\n`);
    }
  } catch (error) {
    console.error(error);
  } finally {
    await app.delete();
  }
}

main();
