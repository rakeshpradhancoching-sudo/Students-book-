
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";

import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";

import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  collection,
  addDoc,
  getDocs,
  query,
  orderBy,
  onSnapshot,
  updateDoc,
  arrayUnion,
  arrayRemove,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";

// Firebase Configuration
const firebaseConfig = {
  apiKey: "AIzaSyCZW_122Hq7Esk7vUETw5SwBkwCgQliEf8",
  authDomain: "students-book-d956b.firebaseapp.com",
  projectId: "students-book-d956b",
  storageBucket: "students-book-d956b.firebasestorage.app",
  messagingSenderId: "528811277495",
  appId: "1:528811277495:web:a7a1f9577338aa806fa132",
  measurementId: "G-KP816DPLWQ"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const provider = new GoogleAuthProvider();

let currentUser = null;
let currentRole = "Student";
let selectedChatUser = null;
let unsubscribeMessages = null;

const $ = (id) => document.getElementById(id);

function showMessage(message) {
  alert(message);
}

// Google Login
$("googleLogin")?.addEventListener("click", async () => {
  currentRole = $("userRole")?.value || "Student";

  try {
    await signInWithPopup(auth, provider);
  } catch (error) {
    if (
      error.code === "auth/popup-blocked" ||
      error.code === "auth/popup-closed-by-user" ||
      error.code === "auth/cancelled-popup-request"
    ) {
      try {
        await signInWithRedirect(auth, provider);
      } catch (redirectError) {
        showMessage(redirectError.message);
      }
    } else {
      showMessage(error.message);
    }
  }
});

// Redirect Login Result
getRedirectResult(auth).catch(error => {
  console.error("Login error:", error);
});

// Logout
$("logoutButton")?.addEventListener("click", async () => {
  try {
    await signOut(auth);
    location.reload();
  } catch (error) {
    showMessage(error.message);
  }
});

// Login Status
onAuthStateChanged(auth, async (user) => {
  currentUser = user;

  if (!user) {
    $("loginArea").style.display = "block";
    $("userArea").style.display = "none";
    $("profileDetails").innerHTML = "<p>Login करने के बाद Profile दिखेगी।</p>";
    return;
  }

  $("loginArea").style.display = "none";
  $("userArea").style.display = "block";
  $("userName").textContent = user.displayName || "User";

  try {
    const userRef = doc(db, "users", user.uid);
    const userSnap = await getDoc(userRef);

    if (!userSnap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        name: user.displayName || "User",
        email: user.email || "",
        photo: user.photoURL || "",
        role: currentRole,
        bio: "",
        createdAt: serverTimestamp()
      });
    }

    await loadProfile();
    loadPosts();
    loadUsers();
  } catch (error) {
    showMessage("डेटा लोड नहीं हुआ: " + error.message);
  }
});

// Save Profile
$("saveProfile")?.addEventListener("click", saveProfile);

async function saveProfile() {
  if (!currentUser) {
    showMessage("पहले Login करें।");
    return;
  }

  const name = $("profileName").value.trim();
  const bio = $("profileBio").value.trim();

  if (!name) {
    showMessage("अपना नाम लिखें।");
    return;
  }

  try {
    await setDoc(doc(db, "users", currentUser.uid), {
      name,
      bio,
      uid: currentUser.uid,
      email: currentUser.email || "",
      photo: currentUser.photoURL || ""
    }, { merge: true });

    $("userName").textContent = name;
    showMessage("Profile Save हो गई!");
    await loadProfile();
    await loadUsers();
  } catch (error) {
    showMessage("Profile Save नहीं हुई: " + error.message);
  }
}

// Load Profile
async function loadProfile() {
  if (!currentUser) return;

  const snap = await getDoc(doc(db, "users", currentUser.uid));

  if (!snap.exists()) return;

  const data = snap.data();

  $("profileName").value = data.name || "";
  $("profileBio").value = data.bio || "";

  $("profileDetails").innerHTML = `
    <div style="text-align:center">
      ${data.photo ? `<img src="${data.photo}" alt="Profile" style="width:90px;height:90px;border-radius:50%;object-fit:cover">` : ""}
      <h3>${escapeHTML(data.name || "User")}</h3>
      <p>${escapeHTML(data.role || "Student")}</p>
      <p>${escapeHTML(data.bio || "अपना परिचय लिखें।")}</p>
      <p>${escapeHTML(data.email || "")}</p>
    </div>
  `;
}

// Safe Text
function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

// Create Post
window.createPost = async function () {
  if (!currentUser) {
    showMessage("पहले Login करें।");
    return;
  }

  const text = $("postText").value.trim();

  if (!text) {
    showMessage("कुछ लिखकर पोस्ट करें।");
    return;
  }

  try {
    await addDoc(collection(db, "posts"), {
      text,
      userId: currentUser.uid,
      userName: currentUser.displayName || "User",
      likes: [],
      createdAt: serverTimestamp()
    });

    $("postText").value = "";
    showMessage("आपकी पोस्ट हो गई!");
  } catch (error) {
    showMessage("पोस्ट नहीं हुई: " + error.message);
  }
};

// Load Posts
function loadPosts() {
  const feed = $("feed");

  const postsQuery = query(
    collection(db, "posts"),
    orderBy("createdAt", "desc")
  );

  onSnapshot(postsQuery, (snapshot) => {
    feed.innerHTML = "";

    if (snapshot.empty) {
      feed.innerHTML = "<p>अभी कोई पोस्ट नहीं है।</p>";
      return;
    }

    snapshot.forEach((postDoc) => {
      const post = postDoc.data();
      const postId = postDoc.id;
      const liked = (post.likes || []).includes(currentUser.uid);

      const card = document.createElement("div");
      card.className = "post-card";
      card.style.cssText = "background:white;padding:15px;margin:12px 0;border-radius:12px;box-shadow:0 2px 8px #ddd";

      const heading = document.createElement("h3");
      heading.textContent = post.userName || "User";

      const content = document.createElement("p");
      content.textContent = post.text || "";

      const likeButton = document.createElement("button");
      likeButton.textContent = liked ? "❤️ Liked" : "🤍 Like";

      likeButton.addEventListener("click", () => toggleLike(postId, liked));

      const commentInput = document.createElement("input");
      commentInput.placeholder = "Comment लिखें";
      commentInput.style.cssText = "width:65%;padding:9px;margin-top:10px";

      const commentButton = document.createElement("button");
      commentButton.textContent = "Comment";

      commentButton.addEventListener("click", async () => {
        const comment = commentInput.value.trim();
        if (!comment) return;

        await addDoc(collection(db, "posts", postId, "comments"), {
          text: comment,
          userId: currentUser.uid,
          userName: currentUser.displayName || "User",
          createdAt: serverTimestamp()
        });

        commentInput.value = "";
        loadComments(postId, card);
      });

      card.append(heading, content, likeButton, document.createElement("br"), commentInput, commentButton);

      const commentsArea = document.createElement("div");
      commentsArea.className = "comments-area";
      card.append(commentsArea);

      feed.append(card);
      loadComments(postId, card);
    });
  }, error => {
    showMessage("Posts लोड नहीं हुईं: " + error.message);
  });
}

// Like Post
async function toggleLike(postId, liked) {
  if (!currentUser) return;

  try {
    const postRef = doc(db, "posts", postId);

    await updateDoc(postRef, {
      likes: liked
        ? arrayRemove(currentUser.uid)
        : arrayUnion(currentUser.uid)
    });
  } catch (error) {
    showMessage(error.message);
  }
}

// Load Comments
async function loadComments(postId, card) {
  try {
    const commentsArea = card.querySelector(".comments-area");
    const snap = await getDocs(
      collection(db, "posts", postId, "comments")
    );

    commentsArea.innerHTML = "<h4>Comments</h4>";

    snap.forEach(commentDoc => {
      const data = commentDoc.data();
      const p = document.createElement("p");
      p.textContent = (data.userName || "User") + ": " + (data.text || "");
      commentsArea.append(p);
    });
  } catch (error) {
    console.error("Comments error:", error);
  }
}

// Search and Show Users
async function loadUsers() {
  if (!currentUser) return;

  try {
    const snap = await getDocs(collection(db, "users"));
    const area = $("chatUsers");
    const results = $("searchResults");

    area.innerHTML = "";
    results.innerHTML = "";

    snap.forEach(userDoc => {
      const data = userDoc.data();

      if (userDoc.id === currentUser.uid) return;

      const button = document.createElement("button");
      button.textContent = (data.name || "User") + " (" + (data.role || "Student") + ")";
      button.style.cssText = "display:block;width:100%;margin:6px 0;padding:10px";

      button.addEventListener("click", () => openChat(userDoc.id, data));

      area.append(button);

      const result = button.cloneNode(true);
      result.addEventListener("click", () => openChat(userDoc.id, data));
      results.append(result);
    });

    if (!snap.size) {
      area.textContent = "अभी कोई दूसरा User नहीं है।";
    }
  } catch (error) {
    showMessage("Users लोड नहीं हुए: " + error.message);
  }
}

// Search Users
$("searchUsers")?.addEventListener("input", async () => {
  const search = $("searchUsers").value.toLowerCase().trim();
  const results = $("searchResults");

  results.innerHTML = "";

  if (!search) return;

  const snap = await getDocs(collection(db, "users"));

  snap.forEach(userDoc => {
    const data = userDoc.data();

    if (
      userDoc.id !== currentUser?.uid &&
      (data.name || "").toLowerCase().includes(search)
    ) {
      const button = document.createElement("button");
      button.textContent = data.name || "User";
      button.addEventListener("click", () => openChat(userDoc.id, data));
      results.append(button);
    }
  });
});

// Open Chat
async function openChat(userId, userData) {
  if (!currentUser) return;

  selectedChatUser = {
    uid: userId,
    name: userData.name || "User"
  };

  $("chatMessages").innerHTML = `
    <h3>Chat with ${escapeHTML(selectedChatUser.name)}</h3>
    <div id="messageList"></div>
  `;

  if (unsubscribeMessages) unsubscribeMessages();

  const roomId = [currentUser.uid, userId].sort().join("_");

  const messagesRef = collection(db, "chats", roomId, "messages");
  const messagesQuery = query(messagesRef, orderBy("createdAt", "asc"));

  unsubscribeMessages = onSnapshot(messagesQuery, (snapshot) => {
    const list = $("messageList");
    if (!list) return;

    list.innerHTML = "";

    snapshot.forEach(messageDoc => {
      const data = messageDoc.data();
      const p = document.createElement("p");

      p.textContent =
        (data.senderId === currentUser.uid ? "आप: " : selectedChatUser.name + ": ") +
        (data.text || "");

      p.style.cssText = "padding:8px;background:#f0e5ff;border-radius:8px;margin:6px 0";
      list.append(p);
    });
  }, error => {
    showMessage("Chat लोड नहीं हुई: " + error.message);
  });
}

// Send Chat Message
$("sendMessage")?.addEventListener("click", sendMessage);

async function sendMessage() {
  if (!currentUser) {
    showMessage("पहले Login करें।");
    return;
  }

  if (!selectedChatUser) {
    showMessage("पहले किसी User को चुनें।");
    return;
  }

  const text = $("messageText").value.trim();

  if (!text) return;

  const roomId = [currentUser.uid, selectedChatUser.uid].sort().join("_");

  try {
    await addDoc(
      collection(db, "chats", roomId, "messages"),
      {
        text,
        senderId: currentUser.uid,
        receiverId: selectedChatUser.uid,
        createdAt: serverTimestamp()
      }
    );

    $("messageText").value = "";
  } catch (error) {
    showMessage("Message नहीं भेजा गया: " + error.message);
  }
}
