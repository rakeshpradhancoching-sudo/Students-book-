
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";
import {
  getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  GoogleAuthProvider, signInWithPopup, signInWithRedirect,
  getRedirectResult, onAuthStateChanged, updateProfile, signOut
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";
import {
  getFirestore, doc, setDoc, getDoc, addDoc, collection,
  query, orderBy, onSnapshot, getDocs, updateDoc,
  arrayUnion, arrayRemove, serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyCZW_122Hq7Esk7vUETw5SwBkwCgQliEf8",
  authDomain: "students-book-d956b.firebaseapp.com",
  projectId: "students-book-d956b",
  storageBucket: "students-book-d956b.firebasestorage.app",
  messagingSenderId: "528811277495",
  appId: "1:528811277495:web:a7f1a9577338aa806fa132",
  measurementId: "G-KP816DPLWQ"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const googleProvider = new GoogleAuthProvider();

const $ = id => document.getElementById(id);
const page = location.pathname.split("/").pop() || "index.html";
let currentUser = null;
let selectedChatUser = null;
let stopPosts = null;
let stopMessages = null;
let allUsers = [];

function showMessage(message) {
  const box = $("authMessage");
  if (box) box.textContent = message;
}

function errorText(error) {
  const messages = {
    "auth/email-already-in-use": "यह Email पहले से रजिस्टर है। Login करें।",
    "auth/invalid-email": "Email सही नहीं है।",
    "auth/weak-password": "Password कम से कम 6 अक्षर का रखें।",
    "auth/invalid-credential": "Email या Password गलत है।",
    "auth/unauthorized-domain": "Firebase Authorized Domains में वेबसाइट का Domain जोड़ें।",
    "auth/popup-closed-by-user": "Google Login बंद कर दिया गया।",
    "permission-denied": "Firestore Rules ने अनुमति नहीं दी।"
  };
  return messages[error.code] || error.message || "कुछ गलती हुई है।";
}

function safe(value = "") {
  return String(value).replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;",
    '"': "&quot;", "'": "&#039;"
  })[c]);
}

async function ensureUser(user, role = "Student") {
  const ref = doc(db, "users", user.uid);
  const snap = await getDoc(ref);

  if (!snap.exists()) {
    await setDoc(ref, {
      name: user.displayName || "Student",
      email: user.email || "",
      role,
      bio: "",
      photo: "",
      createdAt: serverTimestamp()
    });
  }
}

// LOGIN / SIGNUP PAGE
if (page === "index.html") {
  $("signupForm")?.addEventListener("submit", async e => {
    e.preventDefault();

    const name = $("signupName").value.trim();
    const email = $("signupEmail").value.trim();
    const password = $("signupPassword").value;
    const role = $("signupRole").value;

    try {
      showMessage("Account बनाया जा रहा है...");

      const result = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(result.user, { displayName: name });

      await setDoc(doc(db, "users", result.user.uid), {
        name, email, role, bio: "", photo: "",
        createdAt: serverTimestamp()
      }, { merge: true });

      location.href = "home.html";
    } catch (error) {
      console.error(error);
      showMessage(errorText(error));
    }
  });

  $("loginForm")?.addEventListener("submit", async e => {
    e.preventDefault();

    try {
      showMessage("Login हो रहा है...");
      await signInWithEmailAndPassword(
        auth,
        $("loginEmail").value.trim(),
        $("loginPassword").value
      );
      location.href = "home.html";
    } catch (error) {
      console.error(error);
      showMessage(errorText(error));
    }
  });

  async function googleLogin() {
    try {
      showMessage("Google Account खुल रहा है...");
      await signInWithPopup(auth, googleProvider);
      location.href = "home.html";
    } catch (error) {
      console.error(error);

      if (error.code === "auth/popup-blocked") {
        await signInWithRedirect(auth, googleProvider);
      } else {
        showMessage(errorText(error));
      }
    }
  }

  $("googleSignup")?.addEventListener("click", googleLogin);
  $("googleLogin")?.addEventListener("click", googleLogin);

  getRedirectResult(auth).then(async result => {
    if (result?.user) {
      await ensureUser(result.user);
      location.href = "home.html";
    }
  }).catch(error => {
    console.error(error);
    showMessage(errorText(error));
  });
}

// AUTH CHECK ON ALL PAGES
onAuthStateChanged(auth, async user => {
  currentUser = user;

  if (!user) {
    if (page !== "index.html") location.href = "index.html";
    return;
  }

  if (page === "index.html") {
    location.href = "home.html";
    return;
  }

  try {
    await ensureUser(user);

    if (page === "home.html") loadFeed();
    if (page === "explore.html") loadUsers();
    if (page === "profile.html") loadProfile();
    if (page === "chat.html") startChat();
  } catch (error) {
    console.error(error);
    alert("डेटा लोड नहीं हुआ: " + errorText(error));
  }
});

// HOME FEED
function loadFeed() {
  const feed = $("feed");
  if (!feed) return;

  const postsQuery = query(collection(db, "posts"), orderBy("createdAt", "desc"));

  stopPosts = onSnapshot(postsQuery, snapshot => {
    feed.innerHTML = "";

    if (snapshot.empty) {
      feed.textContent = "अभी कोई पोस्ट नहीं है। पहली पोस्ट आप करें!";
      return;
    }

    snapshot.forEach(postDoc => {
      const post = postDoc.data();
      const id = postDoc.id;
      const liked = (post.likes || []).includes(currentUser.uid);

      const div = document.createElement("div");
      div.className = "post";
      div.innerHTML = `
        <strong>${safe(post.userName || "Student")}</strong>
        <small> · Students Book</small>
        <p>${safe(post.text || "")}</p>
        <div class="post-actions">
          <button class="like">${liked ? "❤️ Liked" : "♡ Like"} (${(post.likes || []).length})</button>
          <button class="share">Share</button>
        </div>`;

      div.querySelector(".like").onclick = async () => {
        try {
          const ref = doc(db, "posts", id);
          await updateDoc(ref, {
            likes: liked
              ? arrayRemove(currentUser.uid)
              : arrayUnion(currentUser.uid)
          });
        } catch (error) {
          alert(errorText(error));
        }
      };

      div.querySelector(".share").onclick = async () => {
        const url = location.origin + location.pathname + "#post-" + id;
        try {
          if (navigator.share) {
            await navigator.share({
              title: "Students Book",
              text: post.text || "",
              url
            });
          } else {
            await navigator.clipboard.writeText(url);
            alert("लिंक Copy हो गया!");
          }
        } catch (error) {
          console.log(error);
        }
      };

      feed.appendChild(div);
    });
  }, error => {
    console.error(error);
    feed.textContent = errorText(error);
  });
}

// CREATE POST
$("createPostButton")?.addEventListener("click", async () => {
  const text = $("postText").value.trim();
  if (!text) {
    alert("कुछ लिखकर पोस्ट करें।");
    return;
  }

  try {
    await addDoc(collection(db, "posts"), {
      userId: currentUser.uid,
      userName: currentUser.displayName || "Student",
      text,
      likes: [],
      createdAt: serverTimestamp()
    });

    $("postText").value = "";
    if ($("postMessage")) $("postMessage").textContent = "पोस्ट शेयर हो गई!";
    else location.href = "home.html";
  } catch (error) {
    console.error(error);
    alert(errorText(error));
  }
});

// EXPLORE USERS
async function loadUsers() {
  const results = $("searchResults");
  if (!results) return;

  try {
    const snapshot = await getDocs(collection(db, "users"));
    allUsers = [];

    snapshot.forEach(userDoc => {
      if (userDoc.id !== currentUser.uid) {
        allUsers.push({ uid: userDoc.id, ...userDoc.data() });
      }
    });

    renderUsers(allUsers);
  } catch (error) {
    console.error(error);
    results.textContent = errorText(error);
  }
}

function renderUsers(users) {
  const results = $("searchResults");
  if (!results) return;

  results.innerHTML = "";

  if (!users.length) {
    results.textContent = "कोई दूसरा User अभी नहीं मिला।";
    return;
  }

  users.forEach(user => {
    const div = document.createElement("div");
    div.className = "user";
    div.innerHTML = `
      <strong>${safe(user.name || "Student")}</strong>
      <p>${safe(user.role || "Student")}</p>
      <button>Message</button>`;

    div.querySelector("button").onclick = () => {
      localStorage.setItem("studentsBookChatUser", JSON.stringify({
        uid: user.uid,
        name: user.name || "Student"
      }));
      location.href = "chat.html";
    };

    results.appendChild(div);
  });
}

$("searchUsers")?.addEventListener("input", () => {
  const term = $("searchUsers").value.toLowerCase().trim();
  renderUsers(allUsers.filter(user =>
    (user.name || "").toLowerCase().includes(term) ||
    (user.role || "").toLowerCase().includes(term)
  ));
});

// PROFILE
async function loadProfile() {
  const ref = doc(db, "users", currentUser.uid);
  const snap = await getDoc(ref);
  const profile = snap.exists() ? snap.data() : {};

  if ($("profileName")) $("profileName").value = profile.name || currentUser.displayName || "";
  if ($("profileBio")) $("profileBio").value = profile.bio || "";

  if ($("profileDetails")) {
    $("profileDetails").innerHTML = `
      <h3>${safe(profile.name || currentUser.displayName || "User")}</h3>
      <p>${safe(profile.role || "Student")}</p>
      <p>${safe(profile.email || currentUser.email || "")}</p>`;
  }
}

$("saveProfile")?.addEventListener("click", async () => {
  try {
    const name = $("profileName").value.trim();
    const bio = $("profileBio").value.trim();

    if (!name) {
      alert("नाम लिखें।");
      return;
    }

    await updateProfile(currentUser, { displayName: name });
    await setDoc(doc(db, "users", currentUser.uid), { name, bio }, { merge: true });
    await loadProfile();
    alert("Profile Save हो गई!");
  } catch (error) {
    console.error(error);
    alert(errorText(error));
  }
});

// CHAT
function startChat() {
  const saved = localStorage.getItem("studentsBookChatUser");
  if (!saved) {
    $("chatUsers").textContent = "पहले Explore पेज पर जाकर किसी User को चुनें।";
    return;
  }

  try {
    selectedChatUser = JSON.parse(saved);
    $("chatUsers").textContent = "Chat with " + selectedChatUser.name;
    loadMessages();
  } catch (error) {
    console.error(error);
    $("chatUsers").textContent = "User चुनने के लिए Explore पर जाएँ।";
  }
}

function loadMessages() {
  if (!selectedChatUser || !currentUser) return;

  const roomId = [currentUser.uid, selectedChatUser.uid].sort().join("_");
  const messagesQuery = query(
    collection(db, "chats", roomId, "messages"),
    orderBy("createdAt", "asc")
  );

  stopMessages = onSnapshot(messagesQuery, snapshot => {
    const box = $("chatMessages");
    if (!box) return;

    box.innerHTML = "";

    snapshot.forEach(messageDoc => {
      const message = messageDoc.data();
      const div = document.createElement("div");
      div.className = "post";
      div.innerHTML = `
        <strong>${message.senderId === currentUser.uid ? "You" : safe(selectedChatUser.name)}</strong>
        <p>${safe(message.text || "")}</p>`;
      box.appendChild(div);
    });

    box.scrollTop = box.scrollHeight;
  }, error => {
    console.error(error);
    $("chatMessages").textContent = errorText(error);
  });
}

$("sendMessage")?.addEventListener("click", async () => {
  if (!selectedChatUser) {
    alert("पहले Explore में जाकर किसी User को चुनें।");
    return;
  }

  const text = $("messageText").value.trim();
  if (!text) return;

  const roomId = [currentUser.uid, selectedChatUser.uid].sort().join("_");

  try {
    await addDoc(collection(db, "chats", roomId, "messages"), {
      senderId: currentUser.uid,
      receiverId: selectedChatUser.uid,
      text,
      createdAt: serverTimestamp()
    });

    $("messageText").value = "";
  } catch (error) {
    console.error(error);
    alert(errorText(error));
  }
});

// LOGOUT
$("logoutButton")?.addEventListener("click", async () => {
  try {
    if (stopPosts) stopPosts();
    if (stopMessages) stopMessages();
    localStorage.removeItem("studentsBookChatUser");
    await signOut(auth);
    location.href = "index.html";
  } catch (error) {
    alert(errorText(error));
  }
});
