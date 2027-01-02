// Notices when a newer Granular is online. The version in the header then breathes, and a click moves to it.
const version = find('#version')
const running = version.textContent
let newest = running
let lastCheck = 0

const isNewer = (a, b) => a.slice(1).localeCompare(b.slice(1), 'en', { numeric: true }) > 0

// The page itself says its version, so a release has nothing more to keep up to date.
// Each address is asked only once, so the browser can't answer with a copy. GitHub drops its own at each release.
async function checkVersion() {
  if (document.hidden || !location.protocol.startsWith('http') || Date.now() - lastCheck < 5000) return
  lastCheck = Date.now()
  try {
    const response = await fetch(`${location.pathname}?check=${lastCheck}`, { cache: 'no-store' })
    const online = (await response.text()).match(/id="version"[^>]*>(v[\d.]+)</)?.[1]
    if (!online || !isNewer(online, newest)) return
    newest = online
    version.textContent = `${newest} ready`
    version.disabled = false
  } catch {} // No connection. The next check may have one.
}

// Opening the page under a new address brings it fresh, and its files carry the new version in theirs.
version.onclick = async () => {
  if (!await canLeaveProject()) return
  leaving = true
  location.replace(`${location.pathname}?version=${newest}`)
}
if (new URLSearchParams(location.search).has('version')) history.replaceState(null, '', location.pathname)

checkVersion()
setInterval(checkVersion, 30 * 1000)
document.addEventListener('visibilitychange', checkVersion)
