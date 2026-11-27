<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import type { Ready } from '../catalog/catalog.ts'
import type { HarpProfile } from '../harp/profile.ts'
import { chooseMelody, diagnostic, mapNotes, pitchLabel, rankShifts, selectNotes, shiftLabel } from '../music/melody.ts'
import type { Excerpt, Harmony, Override } from '../music/melody.ts'
import { play, playbackPlan, stopPlayback } from '../music/playback.ts'
import { beat, compare, value, zero } from '../music/score.ts'
import type { Score } from '../music/score.ts'
import { layoutCards } from '../layout/card.ts'
import type { Card } from '../layout/card.ts'
import Icon from './Icon.vue'
import CardDrawing from './CardDrawing.vue'

const props = defineProps<{ score: Score; ready?: Ready; profile: HarpProfile; custom?: HarpProfile; exporting: boolean }>()
const emit = defineEmits<{
  back: []; calibrate: []; alignment: []; profile: [id: string]
  export: [cards: Card[], print: boolean, guides: boolean]
}>()
const parts = computed(() => props.score.parts.filter(part => !part.percussion && part.notes.length))
const partId = ref(parts.value[0].id)
const part = computed(() => parts.value.find(part => part.id === partId.value) ?? parts.value[0])
const range = (pitches: number[]) => {
  const low = pitchLabel(Math.min(...pitches))
  const high = pitchLabel(Math.max(...pitches))
  return low === high ? low : low + '–' + high
}
const partsWithRanges = computed(() => parts.value.map(part => ({
  id: part.id, label: part.label + ' · ' + range(part.notes.map(note => note.pitch)) + ' · ' + part.notes.length + ' notes',
})))
const excerpt = ref<Excerpt>({ start: zero, end: props.score.end })
const measures = computed(() => props.score.measures)
const trimMode = ref<'measure' | 'beat'>(measures.value.length ? 'measure' : 'beat')
const firstMeasure = ref(0)
const lastMeasure = ref(measures.value.length - 1)
const firstBeat = ref('0')
const lastBeat = ref(String(Number(value(props.score.end).toFixed(6))))
const trimError = ref('')
function exactBeat(input: string) {
  const match = /^(\d+)(?:\.(\d{1,6}))?$/.exec(input.trim())
  if (!match) throw Error('Use a nonnegative beat number with up to six decimal places.')
  const decimal = match[2] ?? ''
  const denominator = 10 ** decimal.length
  return beat(Number(match[1]) * denominator + Number(decimal), denominator)
}
function trim() {
  trimError.value = ''
  try {
    if (trimMode.value === 'measure' && firstMeasure.value > lastMeasure.value) throw Error('Select an ending measure after the start.')
    const start = trimMode.value === 'measure' ? measures.value[firstMeasure.value].at : exactBeat(firstBeat.value)
    const rawEnd = trimMode.value === 'measure' ? measures.value[lastMeasure.value + 1]?.at ?? props.score.end : exactBeat(lastBeat.value)
    const end = Math.abs(value(rawEnd) - value(props.score.end)) < 0.0000006 ? props.score.end : rawEnd
    if (compare(start, end) >= 0 || compare(end, props.score.end) > 0) throw Error('Choose a range within the score, with the end after the start.')
    if (!selectNotes(part.value, { start, end }).length) throw Error('This range has no notes in the selected part.')
    excerpt.value = { start, end }
  } catch (error) { trimError.value = (error as Error).message }
}
function resetTrim() {
  firstMeasure.value = 0
  lastMeasure.value = measures.value.length - 1
  firstBeat.value = '0'
  lastBeat.value = String(Number(value(props.score.end).toFixed(6)))
  excerpt.value = { start: zero, end: props.score.end }
  trimError.value = ''
}

const harmony = ref<Harmony>()
const rawNotes = computed(() => selectNotes(part.value, excerpt.value))
const melody = computed(() => chooseMelody(rawNotes.value, harmony.value))
const hasHarmony = computed(() => melody.value.conflicts > 0)
const readyToMap = computed(() => !hasHarmony.value || !!harmony.value)
const ranks = computed(() => rankShifts(melody.value.notes, props.profile))
const selectedShift = ref<number>()
const shift = computed(() => selectedShift.value ?? ranks.value[0].shift)
const shiftOptions = computed(() => [...ranks.value.slice(0, 5),
  ...ranks.value.slice(5).filter(candidate => candidate.shift === 0 || candidate.shift === shift.value)])
const overrides = ref<Record<string, Override>>({})
const mappings = computed(() => mapNotes(melody.value.notes, props.profile, shift.value, overrides.value))
const unresolved = computed(() => mappings.value.filter(m => m.status === 'chromatic' || m.status === 'register'))
const playable = computed(() => mappings.value.filter(m => m.status === 'playable').length)
const edited = computed(() => mappings.value.filter(m => m.edited).length)
const editOnly = ref(true)
const visibleMappings = computed(() => editOnly.value ? mappings.value.filter(m => m.edited || m.string === undefined) : mappings.value)
const notePage = ref(0)
const notePages = computed(() => Math.max(1, Math.ceil(visibleMappings.value.length / 20)))
const editedRows = computed(() => visibleMappings.value.slice(notePage.value * 20, notePage.value * 20 + 20))
watch(notePages, total => { notePage.value = Math.min(notePage.value, total - 1) })
watch(editOnly, () => { notePage.value = 0 })
function changeNote(id: string, event: Event) {
  const value = (event.target as HTMLSelectElement).value
  if (value === '') delete overrides.value[id]
  else overrides.value[id] = value === 'rest' ? 'rest' : Number(value)
}
function octavePitches(pitch: number) {
  return props.profile.pitches.filter(candidate => candidate !== pitch && (candidate - pitch) % 12 === 0)
}

const pageIndex = ref(0)
const guides = ref(true)
const cards = computed(() => readyToMap.value && mappings.value.length
  ? layoutCards(props.score, excerpt.value, mappings.value, props.profile, props.ready?.provenance.attribution) : [])
const current = computed(() => cards.value[Math.min(pageIndex.value, cards.value.length - 1)])
const exportable = computed(() => readyToMap.value && playable.value > 0 && !unresolved.value.length && !props.exporting)
const playing = ref<'original' | 'adapted'>()
const audioError = ref('')
function stop() { stopPlayback(); playing.value = undefined }
async function listen(mode: 'original' | 'adapted') {
  if (playing.value === mode) { stop(); return }
  audioError.value = ''
  playing.value = mode
  const timeline = mode === 'adapted' ? mappings.value : mapNotes(rawNotes.value, props.profile, 0, {})
  try { await play(playbackPlan(props.score, excerpt.value, timeline, mode === 'adapted'), stop) }
  catch (error) { stop(); audioError.value = (error as Error).message }
}
watch([partId, excerpt, () => props.profile.id], () => {
  selectedShift.value = undefined
  pageIndex.value = 0
  notePage.value = 0
  stop()
})
watch(partId, () => { harmony.value = undefined })
watch([shift, harmony, mappings], stop)
onBeforeUnmount(stop)
</script>

<template>
  <main class="shell editor">
    <button class="text-button breadcrumb" type="button" @click="emit('back')"><Icon name="library" :size="16" /> Song library</button>
    <div class="editor-heading">
      <div>
        <p class="eyebrow"><Icon name="music" :size="16" /> Card editor</p>
        <h1 tabindex="-1">{{ score.title }}</h1>
        <p>{{ ready ? ready.artist + ' · ' + ready.section : score.source.name }}</p>
      </div>
      <div class="actions export-actions">
        <button class="button secondary" type="button" :disabled="!exportable" @click="emit('export', cards, false, guides)"><Icon name="download" /> Download PDF</button>
        <button class="button primary" type="button" :disabled="!exportable" @click="emit('export', cards, true, guides)"><Icon name="print" /> Print card</button>
      </div>
    </div>
    <ul v-if="score.warnings.length" class="alert warnings"><li v-for="warning in score.warnings" :key="warning">{{ warning }}</li></ul>
    <div class="editor-grid">
      <aside class="editor-tools">
        <section class="panel">
          <h2>Select a melody</h2>
          <label>Melody part
            <select v-model="partId">
              <option v-for="option in partsWithRanges" :key="option.id" :value="option.id">{{ option.label }}</option>
            </select>
          </label>
          <details class="trim">
            <summary>Trim to a section</summary>
            <form class="trim-form" @submit.prevent="trim">
              <label>Trim by<select v-model="trimMode"><option v-if="measures.length" value="measure">Measure</option><option value="beat">Quarter-note beat</option></select></label>
              <div v-if="trimMode === 'measure'" class="field-grid">
                <label>First measure<select v-model="firstMeasure"><option v-for="(measure, i) in measures" :key="i" :value="i">{{ measure.label }}</option></select></label>
                <label>Last measure<select v-model="lastMeasure"><option v-for="(measure, i) in measures" :key="i" :value="i">{{ measure.label }}</option></select></label>
              </div>
              <template v-else>
                <p class="small muted">Beat 0 is the start. The end beat is excluded.</p>
                <div class="field-grid">
                  <label>Start beat<input v-model="firstBeat" inputmode="decimal" /></label>
                  <label>End beat<input v-model="lastBeat" inputmode="decimal" /></label>
                </div>
              </template>
              <p v-if="trimError" class="alert" role="alert">{{ trimError }}</p>
              <div class="actions"><button class="button secondary compact" type="submit">Apply trim</button><button class="text-button" type="button" @click="resetTrim">Reset</button></div>
            </form>
          </details>
          <label v-if="hasHarmony">Overlapping notes
            <select v-model="harmony">
              <option :value="undefined">Choose a single-note melody</option>
              <option value="highest">Use the highest pitch at each onset</option>
              <option value="lowest">Use the lowest pitch at each onset</option>
            </select>
            <span class="muted small">{{ melody.conflicts }} overlapping onsets. Your choice keeps each onset and shortens any hold that overlaps the following pluck.</span>
          </label>
          <div class="play-actions">
            <button class="button secondary compact" type="button" :disabled="!rawNotes.length" @click="listen('original')">
              <Icon :name="playing === 'original' ? 'stop' : 'play'" :size="16" /> {{ playing === 'original' ? 'Stop' : 'Original' }}
            </button>
            <button class="button secondary compact" type="button" :disabled="!readyToMap || !playable" @click="listen('adapted')">
              <Icon :name="playing === 'adapted' ? 'stop' : 'play'" :size="16" /> {{ playing === 'adapted' ? 'Stop' : 'Harp version' }}
            </button>
          </div>
          <p v-if="audioError" class="alert" role="alert">{{ audioError }}</p>
        </section>
        <section class="panel fit">
          <h2>Fit to the harp</h2>
          <label>Harp profile
            <select :value="profile.id" @change="emit('profile', ($event.target as HTMLSelectElement).value)">
              <option value="music-maker-provisional">Music Maker · provisional</option>
              <option v-if="custom" :value="custom.id">{{ custom.name }} · {{ custom.status }}</option>
            </select>
          </label>
          <button class="text-button" type="button" @click="emit('calibrate')"><Icon name="sliders" :size="16" /> Calibrate your harp</button>
          <label v-if="readyToMap && rawNotes.length">Transposition
            <select :value="shift" @change="selectedShift = Number(($event.target as HTMLSelectElement).value)">
              <option v-for="(option, i) in shiftOptions" :key="option.shift" :value="option.shift">
                {{ shiftLabel(option.shift) }}{{ i === 0 ? ' · recommended' : '' }} ({{ option.count }}/{{ melody.notes.length }})
              </option>
            </select>
          </label>
          <p v-if="readyToMap && rawNotes.length" class="fit-summary" aria-live="polite">
            <span><Icon name="check" :size="16" /> {{ playable }} playable</span>
            <span v-if="unresolved.length" class="needs-review">{{ unresolved.length }} to resolve</span>
            <span v-if="edited">{{ edited }} edited</span>
          </p>
        </section>
      </aside>
      <div class="editor-output">
        <section class="panel preview-panel" aria-label="Card preview">
          <div class="panel-heading">
            <div><h2>Card preview</h2><p>US Letter landscape · Actual Size / 100%</p></div>
            <label class="checkbox-line"><input v-model="guides" type="checkbox" /> String guides</label>
          </div>
          <div v-if="profile.status === 'provisional'" class="provisional">
            <span><strong>Provisional alignment.</strong> Song PDFs are marked as demos.</span>
            <button class="text-button" type="button" :disabled="exporting" @click="emit('alignment')">Get alignment test</button>
          </div>
          <div v-if="current" class="paper-stage"><CardDrawing :card="current" :guides="guides" /></div>
          <div v-else class="paper-stage empty-preview">{{ hasHarmony ? 'Choose how to handle the overlapping notes to preview a card.' : 'Choose an excerpt with notes to preview a card.' }}</div>
          <div v-if="current" class="page-controls">
            <span>Card {{ current.index }} of {{ current.total }} · Measure{{ current.from === current.through ? ' ' + current.from : 's ' + current.from + '–' + current.through }}</span>
            <div class="actions" v-if="cards.length > 1">
              <button class="button secondary compact" type="button" :disabled="current.index === 1" @click="pageIndex = current.index - 2">Previous</button>
              <button class="button secondary compact" type="button" :disabled="current.index === current.total" @click="pageIndex = current.index">Next</button>
            </div>
          </div>
          <p v-if="unresolved.length && readyToMap" class="alert">Resolve every unsupported note below before printing or downloading.</p>
          <p v-else-if="readyToMap && mappings.length && !playable" class="alert">Keep at least one playable note to export a card.</p>
        </section>

        <section v-if="readyToMap && mappings.length" class="panel notes-panel">
          <div class="panel-heading"><h2>Note edits</h2><label class="checkbox-line"><input v-model="editOnly" type="checkbox" /> Show only edits and issues</label></div>
          <p v-if="!editedRows.length" class="muted">All notes in this excerpt fit the selected harp.</p>
          <div v-else class="table-scroll">
            <table><thead><tr><th>Location</th><th>Original</th><th>Harp version</th><th>Substitute or rest</th></tr></thead>
              <tbody><tr v-for="mapping in editedRows" :key="mapping.note.id">
                <td>{{ diagnostic(score, mapping.note) }} <span class="small muted">· Beat {{ Number(value(mapping.note.start).toFixed(3)) }}</span></td>
                <td>{{ pitchLabel(mapping.note.pitch) }}</td>
                <td>
                  {{ mapping.status === 'rest' ? 'Rest' : pitchLabel(mapping.pitch) }}
                  <span v-if="mapping.octaveJump" class="row-status">Octave jump</span>
                  <span v-else-if="mapping.status === 'chromatic' || mapping.status === 'register'" class="row-status needs-review">{{ mapping.status === 'chromatic' ? 'Pitch unavailable' : 'Outside range' }}</span>
                </td>
                <td><select :aria-label="'Edit ' + pitchLabel(mapping.note.pitch) + ' at beat ' + value(mapping.note.start)" :value="overrides[mapping.note.id] ?? ''" @change="changeNote(mapping.note.id, $event)">
                  <option value="">Use transposition</option>
                  <option value="rest">Rest of same length</option>
                  <optgroup v-if="octavePitches(mapping.note.pitch + shift).length" label="Same pitch class">
                    <option v-for="pitch in octavePitches(mapping.note.pitch + shift)" :key="pitch" :value="pitch">{{ pitchLabel(pitch) }} · octave change</option>
                  </optgroup>
                  <optgroup label="Playable strings">
                    <option v-for="pitch in profile.pitches.filter(p => !octavePitches(mapping.note.pitch + shift).includes(p))" :key="pitch" :value="pitch">{{ pitchLabel(pitch) }}</option>
                  </optgroup>
                </select></td>
              </tr></tbody>
            </table>
          </div>
          <div v-if="notePages > 1" class="page-controls">
            <span>Notes · {{ notePage + 1 }} / {{ notePages }}</span>
            <div class="actions">
              <button class="button secondary compact" type="button" :disabled="notePage === 0" @click="notePage--">Previous</button>
              <button class="button secondary compact" type="button" :disabled="notePage + 1 === notePages" @click="notePage++">Next</button>
            </div>
          </div>
        </section>
      </div>
    </div>
  </main>
</template>
