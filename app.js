
const posts = [];

function createPost() {
  const input = document.getElementById("postText");
  const text = input.value.trim();

  if (!text) {
    alert("अपनी पोस्ट लिखिए!");
    return;
  }

  posts.unshift({
    id: Date.now(),
    text: text,
    likes: 0,
    comments: []
  });

  input.value = "";
  showPosts();
}

function showPosts() {
  const feed = document.getElementById("feed");
  feed.innerHTML = "";

  posts.forEach(post => {
    const article = document.createElement("article");
    article.className = "post";

    const title = document.createElement("h3");
    title.textContent = "👤 Students Book Member";

    const content = document.createElement("p");
    content.textContent = post.text;

    const likeButton = document.createElement("button");
    likeButton.textContent = `❤️ Like (${post.likes})`;

    likeButton.onclick = () => {
      post.likes++;
      showPosts();
    };

    const commentButton = document.createElement("button");
    commentButton.textContent = "💬 Comment";

    commentButton.onclick = () => {
      const comment = prompt("अपना Comment लिखें:");

      if (comment && comment.trim()) {
        post.comments.push(comment.trim());
        showPosts();
      }
    };

    article.append(title, content, likeButton, commentButton);

    post.comments.forEach(comment => {
      const p = document.createElement("p");
      p.textContent = "💬 " + comment;
      article.appendChild(p);
    });

    feed.appendChild(article);
  });
}

function searchPosts() {
  const query = prompt("क्या खोजना चाहते हैं?");
  if (!query) return;

  const results = posts.filter(post =>
    post.text.toLowerCase().includes(query.toLowerCase())
  );

  alert(
    results.length
      ? results.map(post => post.text).join("\n\n")
      : "कोई पोस्ट नहीं मिली।"
  );
}
