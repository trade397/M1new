// firebase.js
import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyDmXcGfqYORnPbCyR1sKBJ4Wjsj-MhA27g",
  authDomain: "newf-ab952.firebaseapp.com",
  projectId: "newf-ab952",
  storageBucket: "newf-ab952.firebasestorage.app",
  messagingSenderId: "93457297894",
  appId: "1:93457297894:web:bd4f82af8488338a0ca627",
  measurementId: "G-BG8FLE9VV4",
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

export { auth, db };
