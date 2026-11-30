// Stack It: the build log on Behind the build, read live from the GitHub API.
// Unauthenticated requests are limited to 60 an hour per visitor, plenty for one page.

const REPO = 'AdvancedUno/us-debt-stack';
const list = document.querySelector('.buildlog');

const dateFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

function item(date, text, url) {
  const li = document.createElement('li');
  const time = document.createElement('time');
  time.dateTime = date.toISOString();
  time.textContent = dateFormat.format(date);
  const link = document.createElement('a');
  link.href = url;
  link.textContent = text;
  li.append(time, link);
  return li;
}

async function load() {
  try {
    const res = await fetch(`https://api.github.com/repos/${REPO}/commits?per_page=50`, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const commits = await res.json();
    list.replaceChildren(...commits.map((c) => item(
      new Date(c.commit.author.date),
      c.commit.message.split('\n')[0], // first line only
      c.html_url,
    )));
  } catch (err) {
    console.warn('[stack-it] build log unavailable.', err);
    const li = document.createElement('li');
    const link = document.createElement('a');
    link.href = `https://github.com/${REPO}/commits/main`;
    link.textContent = 'See the commit history on GitHub';
    li.append('The build log couldn’t load right now. ', link, '.');
    list.replaceChildren(li);
  }
}

load();
