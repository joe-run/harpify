<script setup lang="ts">
import { computed, nextTick, onMounted, ref, shallowRef } from 'vue'
import { group, providerSearch, search } from './catalog/catalog.ts'
import type { Entry, External, Ready } from './catalog/catalog.ts'
import { defaultProfile, readProfile } from './harp/profile.ts'
import type { HarpProfile } from './harp/profile.ts'
import { validateScore } from './music/score.ts'
import type { Score } from './music/score.ts'
import { calibrationCard } from './layout/card.ts'
import type { Card } from './layout/card.ts'
import Icon from './components/Icon.vue'
import HeroCard from './components/HeroCard.vue'
import Editor from './components/Editor.vue'
import Calibration from './components/Calibration.vue'

const entries = shallowRef<Entry[]>([])
const score = shallowRef<Score>()
const readyEntry = shallowRef<Ready>()
const sourceEntry = shallowRef<External>()
const editorKey = ref(0)
const query = ref('')
const tab = ref<'ready' | 'external'>('ready')
const catalogStatus = ref<'loading' | 'loaded' | 'failed'>('loading')
const pending = ref('')
const catalogError = ref('')
const exportError = ref('')
const fileError = ref('')
const importing = ref(false)
const exporting = ref(false)
const dialog = ref<HTMLDialogElement>()
const dialogMode = ref<'import' | 'calibrate' | 'source'>()
const calibrationKey = ref(0)
const sourceUrl = ref('')
const file = shallowRef<File>()
const searchField = ref<HTMLInputElement>()
const browse = ref<HTMLElement>()
const custom = shallowRef(readProfile())
const profile = shallowRef<HarpProfile>(custom.value ?? defaultProfile)
const results = computed(() => search(entries.value, query.value))
const ready = computed(() => group(results.value.filter(entry => entry.availability === 'ready')))
const external = computed(() => group(results.value.filter(entry => entry.availability === 'external')))
const readyCount = computed(() => ready.value.length)
const externalCount = computed(() => external.value.length)
const providerLinks = computed(() => providerSearch(query.value.trim()))
const sourceInstructions = computed(() => {
  switch (sourceEntry.value?.provider) {
    case 'Hooktheory':
      return 'Open the TheoryTab and choose a section with a clear melody. If the tab and your Hookpad account allow it, open the section in Hookpad and export MIDI. A separate melody track gives the best results.'
    case 'MuseScore':
      return 'Look for a lead sheet or isolated melody. Download MusicXML or MIDI if your account and the score offer it. For MSCZ or MSCX, open the file in MuseScore Studio and export MusicXML.'
    default:
      return 'Use the listing as a reference to make your own melody transcription in MusicXML or MIDI.'
  }
})
function changeQuery(event: Event) {
  query.value = (event.target as HTMLInputElement).value
  tab.value = readyCount.value || !externalCount.value ? 'ready' : 'external'
  catalogError.value = ''
}
function clearQuery() {
  query.value = ''
  tab.value = 'ready'
  catalogError.value = ''
  searchField.value?.focus()
}

async function catalog() {
  catalogStatus.value = 'loading'
  try {
    const response = await fetch('/catalog/manifest.json')
    if (!response.ok) throw Error()
    const data = await response.json()
    if (data.version !== 1 || !Array.isArray(data.entries)) throw Error()
    entries.value = data.entries
    catalogStatus.value = 'loaded'
  } catch { catalogStatus.value = 'failed' }
}
async function selectScore(melody: Score, entry?: Ready) {
  score.value = melody
  readyEntry.value = entry
  exportError.value = ''
  editorKey.value++
  closeDialog()
  await nextTick()
  window.scrollTo({ top: 0 })
  document.querySelector<HTMLElement>('.editor h1')?.focus({ preventScroll: true })
}
async function create(entry: Ready) {
  if (pending.value) return
  pending.value = entry.id
  catalogError.value = ''
  try {
    const response = await fetch(entry.asset)
    if (!response.ok) throw Error()
    const data = validateScore(await response.json())
    await selectScore(data, entry)
  } catch { catalogError.value = 'Could not load “' + entry.title + '.” Try again, choose another song, or import a file.' }
  finally { pending.value = '' }
}
function library() {
  score.value = undefined
  readyEntry.value = undefined
  exportError.value = ''
  void nextTick(() => { window.scrollTo({ top: 0 }) })
}
function goBrowse() {
  if (score.value) library()
  void nextTick(() => { browse.value?.scrollIntoView({ behavior: 'smooth', block: 'start' }); searchField.value?.focus({ preventScroll: true }) })
}
async function openDialog(mode: 'import' | 'calibrate' | 'source') {
  fileError.value = ''
  exportError.value = ''
  if (mode === 'calibrate') calibrationKey.value++
  dialogMode.value = mode
  await nextTick()
  if (!dialog.value?.open) dialog.value?.showModal()
}
function closeDialog() {
  if (dialog.value?.open) dialog.value.close()
}
function cancelDialog(event: Event) {
  if (importing.value) event.preventDefault()
}
function showImport(url = '') {
  file.value = undefined
  sourceUrl.value = url
  void openDialog('import')
}
function showSource(entry: External) {
  sourceEntry.value = entry
  void openDialog('source')
}
function setFile(event: Event) { file.value = (event.target as HTMLInputElement).files?.[0]; fileError.value = '' }
function dropFile(event: DragEvent) { file.value = event.dataTransfer?.files[0]; fileError.value = '' }
async function upload() {
  if (!file.value || importing.value) return
  importing.value = true
  fileError.value = ''
  try {
    const { importScore } = await import('./import/index.ts')
    await selectScore(await importScore(file.value, sourceUrl.value.trim() || undefined))
  } catch (error) { fileError.value = (error as Error).message || 'The score could not be read.' }
  finally { importing.value = false }
}

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
async function exportCards(cards: Card[], print: boolean, guides: boolean) {
  if (exporting.value) return
  exportError.value = ''
  exporting.value = true
  const popup = print ? window.open('', '_blank') : null
  if (popup) {
    popup.opener = null
    popup.document.title = 'Harpify print view'
    popup.document.body.textContent = 'Generating your card…'
  }
  try {
    const { cardPdf } = await import('./export/pdf.ts')
    const blob = new Blob([await cardPdf(cards, guides)], { type: 'application/pdf' })
    const filename = (cards[0].title.replace(/[^\p{L}\p{N}-]+/gu, '-').replace(/^-|-$/g, '') || 'harpify-card') + '.pdf'
    if (popup && !popup.closed) {
      const url = URL.createObjectURL(blob)
      popup.location.replace(url)
      const timer = window.setInterval(() => {
        if (!popup.closed) return
        clearInterval(timer)
        URL.revokeObjectURL(url)
      }, 3000)
    } else {
      download(blob, filename)
      if (print) exportError.value = 'The PDF was downloaded. Open it and print in US Letter landscape at Actual Size / 100%.'
    }
  } catch (error) {
    popup?.close()
    exportError.value = (error as Error).message || 'The PDF could not be generated.'
  } finally { exporting.value = false }
}
function alignment(active = profile.value) { void exportCards([calibrationCard(active)], false, true) }
function profileSaved(saved: HarpProfile) {
  custom.value = saved
  profile.value = saved
  closeDialog()
}
function exportProfile(current: HarpProfile) {
  download(new Blob([JSON.stringify(current, null, 2)], { type: 'application/json' }), 'harpify-profile.json')
}
onMounted(() => {
  void catalog()
  if (location.pathname === '/import') showImport()
  else if (location.pathname === '/calibrate') void openDialog('calibrate')
})
</script>

<template>
  <a class="skip-link" href="#main">Skip to content</a>
  <header class="site-header">
    <div class="shell header-content">
      <button class="brand" type="button" aria-label="Harpify home" @click="library">
        <span class="brand-mark"><Icon name="harp" :size="22" /></span><span>harpify<span class="brand-period">.</span></span>
      </button>
      <nav aria-label="Main navigation">
        <button class="nav-link nav-library" :class="{ active: !score }" type="button" @click="goBrowse"><Icon name="library" :size="17" /> Song library</button>
        <button class="nav-link calibrate-link" type="button" aria-label="Calibrate" @click="openDialog('calibrate')"><Icon name="sliders" :size="18" /> <span>Calibrate</span></button>
        <button class="button secondary nav-import" type="button" @click="showImport()"><Icon name="upload" :size="17" /> Import file</button>
      </nav>
    </div>
  </header>

  <Editor v-if="score" id="main" :key="editorKey" :score="score" :ready="readyEntry" :profile="profile" :custom="custom" :exporting="exporting"
    @back="library" @calibrate="openDialog('calibrate')" @profile="profile = $event === custom?.id ? custom ?? defaultProfile : defaultProfile"
    @alignment="alignment()" @export="exportCards" />

  <main v-else id="main">
    <section class="hero">
      <div class="shell hero-layout">
        <div class="hero-copy">
          <p class="eyebrow"><Icon name="harp" :size="17" /> For the 15-string Music Maker lap harp</p>
          <h1>Music for your<br /><em>lap harp.</em></h1>
          <p>Find a melody you love and turn it into a printable card. Slide it under the strings and follow the dots.</p>
          <div class="hero-actions">
            <button class="button hero-primary" type="button" @click="goBrowse"><Icon name="library" :size="19" /> Browse songs</button>
            <button class="button hero-secondary" type="button" @click="showImport()"><Icon name="upload" :size="19" /> Import a melody</button>
          </div>
        </div>
        <HeroCard />
      </div>
    </section>

    <section ref="browse" class="shell browse" aria-labelledby="library-heading">
      <div class="browse-top">
        <div class="browse-title">
          <p class="eyebrow"><Icon name="music" :size="16" /> Song library</p>
          <h2 id="library-heading">Find a song</h2>
        </div>
        <div class="search-box">
          <Icon name="search" :size="22" />
          <input ref="searchField" type="search" aria-label="Search by song or artist" placeholder="Search by song or artist" :value="query" @input="changeQuery" />
          <button v-if="query" class="icon-button" type="button" aria-label="Clear search" @click="clearQuery"><Icon name="close" :size="18" /></button>
        </div>
      </div>
      <div v-if="catalogStatus === 'loading'" class="notice" role="status">Loading songs…</div>
      <div v-else-if="catalogStatus === 'failed'" class="notice"><p role="alert">The song library couldn’t load. You can still import a local file.</p><button type="button" class="button secondary" @click="catalog">Try again</button></div>
      <template v-else>
        <div class="library-tabs" role="group" aria-label="Song availability">
          <button type="button" :class="{ selected: tab === 'ready' }" :aria-pressed="tab === 'ready'" @click="tab = 'ready'"><Icon name="paper" :size="17" /> Ready to print <span>{{ readyCount }}</span></button>
          <button type="button" :class="{ selected: tab === 'external' }" :aria-pressed="tab === 'external'" @click="tab = 'external'"><Icon name="link" :size="17" /> External scores <span>{{ externalCount }}</span></button>
        </div>
        <p v-if="catalogError" class="alert" role="alert">{{ catalogError }}</p>

        <div v-if="tab === 'ready' && readyCount" class="song-grid">
          <article v-for="versions in ready" :key="versions[0].workId" class="song-card">
            <div class="song-head">
              <div :class="['song-icon', versions[0].theme]"><Icon :name="versions[0].id === 'morning-light' ? 'spark' : 'music'" :size="23" /></div>
              <span class="level">{{ versions[0].level }}</span>
            </div>
            <h3>{{ versions[0].title }}</h3>
            <p class="artist">{{ versions[0].artist }}</p>
            <p class="song-description">{{ versions[0].description }}</p>
            <div v-for="version in versions" :key="version.id" class="song-action">
              <span>{{ version.section }} · {{ version.provider }}</span>
              <button class="button song-button" type="button" :disabled="!!pending" @click="create(version)"><Icon name="paper" :size="16" /> {{ pending === version.id ? 'Loading…' : 'Create card' }}</button>
            </div>
          </article>
        </div>
        <div v-else-if="tab === 'external' && externalCount" class="external-grid">
          <article v-for="versions in external" :key="versions[0].workId" class="song-card">
            <h3>{{ versions[0].title }}</h3><p class="artist">{{ versions[0].artist }}</p>
            <div v-for="version in versions" :key="version.id" class="external-version">
              <p><strong>{{ version.provider }}</strong> · {{ version.section }}</p><p class="muted">{{ version.description }}</p>
              <button class="button song-button" type="button" @click="showSource(version)"><Icon name="link" :size="16" /> Open source</button>
            </div>
          </article>
        </div>
        <div v-else class="notice no-results">
          <Icon name="search" :size="28" />
          <h3>{{ !readyCount && !externalCount && query ? 'No songs found' : tab === 'ready' ? 'No ready cards match' : 'No external scores match' }}</h3>
          <p>Search a source library or import a MusicXML or MIDI file you already have.</p>
          <div class="actions">
            <a v-for="provider in providerLinks" :key="provider.name" class="button secondary" :href="provider.url" target="_blank" rel="noopener noreferrer">{{ provider.name }}</a>
            <button class="button primary" type="button" @click="showImport()"><Icon name="upload" :size="18" /> Import file</button>
          </div>
        </div>
      </template>
      <aside class="import-banner">
        <div class="banner-icon"><Icon name="upload" :size="24" /></div>
        <div><h3>Bring your own melody</h3><p>Import a MusicXML or MIDI file from MuseScore, Hooktheory, or your notation app.</p></div>
        <button class="button secondary" type="button" @click="showImport()">Import file</button>
      </aside>
    </section>
  </main>

  <p v-if="exportError && !dialog?.open" class="shell alert app-alert" role="alert">{{ exportError }}</p>
  <footer class="site-footer">
    <div class="shell footer-content">
      <div class="footer-brand"><span class="brand-mark"><Icon name="harp" :size="18" /></span> Harpify</div>
      <span>Printable song cards for the Music Maker lap harp.</span>
      <button class="text-button" type="button" @click="openDialog('calibrate')"><Icon name="sliders" :size="16" /> Printer calibration</button>
    </div>
  </footer>

  <dialog ref="dialog" aria-labelledby="dialog-title" @click.self="!importing && closeDialog()" @cancel="cancelDialog">
    <Calibration v-if="dialogMode === 'calibrate'" :key="calibrationKey" :profile="profile" @close="closeDialog" @saved="profileSaved" @alignment="alignment" @download="exportProfile" />
    <div v-else-if="dialogMode === 'source' && sourceEntry" class="dialog-content">
      <div class="dialog-heading">
        <div><p class="eyebrow"><Icon name="link" :size="16" /> External score</p><h2 id="dialog-title">{{ sourceEntry.title }}</h2><p>{{ sourceEntry.artist }} · {{ sourceEntry.provider }}</p></div>
        <button class="icon-button" type="button" aria-label="Close source" @click="closeDialog"><Icon name="close" /></button>
      </div>
      <p>{{ sourceInstructions }}</p><p class="muted">{{ sourceEntry.description }}</p>
      <div class="actions">
        <a class="button secondary" :href="sourceEntry.sourceUrl" target="_blank" rel="noopener noreferrer"><Icon name="link" :size="17" /> Open {{ sourceEntry.provider }}</a>
        <button class="button primary" type="button" @click="showImport(sourceEntry.sourceUrl)"><Icon name="upload" :size="18" /> Import file</button>
      </div>
    </div>
    <form v-else-if="dialogMode === 'import'" class="dialog-content" @submit.prevent="upload">
      <div class="dialog-heading">
        <div><h2 id="dialog-title">Import a melody</h2><p>Your file stays in this browser.</p></div>
        <button class="icon-button" type="button" aria-label="Close import" :disabled="importing" @click="closeDialog"><Icon name="close" /></button>
      </div>
      <label class="drop-zone" @dragover.prevent @drop.prevent="dropFile">
        <Icon name="upload" :size="27" />
        <strong>{{ file?.name ?? 'Choose a file or drop it here' }}</strong>
        <span>MusicXML, MXL, or MIDI · Up to 5 MB</span>
        <input type="file" aria-label="Melody file" accept=".musicxml,.mxl,.xml,.mid,.midi" @change="setFile" />
      </label>
      <label>Source URL <span class="muted">(optional)</span><input v-model="sourceUrl" type="url" placeholder="https://…" /></label>
      <p v-if="fileError" class="alert" role="alert">{{ fileError }}</p>
      <div class="actions"><button class="button primary" type="submit" :disabled="!file || importing">{{ importing ? 'Reading score…' : 'Review melody' }}</button></div>
    </form>
    <p v-if="exportError && dialogMode === 'calibrate'" class="alert dialog-alert" role="alert">{{ exportError }}</p>
  </dialog>
</template>
