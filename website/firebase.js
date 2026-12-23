import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { initializeAuth, browserLocalPersistence } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyD1Uwz7OiAZPfJkgAkVIXVroWCfn2YcSv0",
  authDomain: "lapak-bekas-5e649.firebaseapp.com",
  projectId: "lapak-bekas-5e649",
  storageBucket: "lapak-bekas-5e649.firebasestorage.app",
  messagingSenderId: "969005235247",
  appId: "1:969005235247:web:69f81d87a0cbe197491ada"
};

const app = initializeApp(firebaseConfig);

export const auth = initializeAuth(app, { persistence: browserLocalPersistence });
export const db = getFirestore(app);
