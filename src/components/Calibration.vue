<script setup lang="ts">
import { ref } from 'vue'
import { defaultProfile, saveProfile, validateProfile } from '../harp/profile.ts'
import type { HarpProfile, Point } from '../harp/profile.ts'
import { pitchLabel } from '../music/melody.ts'
import Icon from './Icon.vue'

const props = defineProps<{ profile: HarpProfile }>()
const emit = defineEmits<{ close: []; saved: [profile: HarpProfile]; alignment: [profile: HarpProfile]; download: [value: HarpProfile] }>()
const error = ref('')
const name = ref(props.profile.id === defaultProfile.id ? 'My Music Maker' : props.profile.name)
const outline = ref(props.profile.outline.map(p => p.x + ', ' + p.y).join('\n'))
const margin = ref(props.profile.margin)
const insertion = ref(props.profile.insertion)
const verified = ref(props.profile.status === 'calibrated')
const rows = ref(props.profile.strings.map(({ a, b }, i) => ({ pitch: props.profile.pitches[i], a: { ...a }, b: { ...b } })))
function load(profile: HarpProfile) {
  name.value = profile.name
  outline.value = profile.outline.map(p => p.x + ', ' + p.y).join('\n')
  margin.value = profile.margin
  insertion.value = profile.insertion
  verified.value = profile.status === 'calibrated'
  rows.value = profile.strings.map(({ a, b }, i) => ({ pitch: profile.pitches[i], a: { ...a }, b: { ...b } }))
}
const number = (value: number | string) => value === '' ? NaN : Number(value)
function draft() {
  const vertices = outline.value.trim().split(/\n+/g).map((row): Point => {
    const fields = row.split(',').map(field => field.trim())
    if (fields.length !== 2) throw Error('Enter exactly two comma-separated coordinates per outline vertex.')
    return { x: number(fields[0]), y: number(fields[1]) }
  })
  return validateProfile({
    id: 'custom-music-maker', name: name.value, outline: vertices, margin: number(margin.value), insertion: insertion.value,
    status: verified.value ? 'calibrated' : 'provisional', pitches: rows.value.map(row => number(row.pitch)),
    strings: rows.value.map(({ a, b }) => ({ a: { x: number(a.x), y: number(a.y) }, b: { x: number(b.x), y: number(b.y) } })),
  })
}
function act(action: 'save' | 'alignment' | 'download') {
  error.value = ''
  try {
    const profile = draft()
    if (action === 'save') emit('saved', saveProfile(profile))
    else if (action === 'alignment') emit('alignment', profile)
    else emit('download', profile)
  } catch (failure) { error.value = (failure as Error).message }
}
async function read(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  error.value = ''
  try {
    if (file.size > 64 * 1024) throw Error('Choose a profile JSON file smaller than 64 KB.')
    load(validateProfile(JSON.parse(await file.text())))
  } catch (failure) { error.value = (failure as Error).message }
  finally { input.value = '' }
}
</script>

<template>
  <form class="dialog-content calibration-form" @submit.prevent="act('save')" @input="verified = false">
    <div class="dialog-heading">
      <div><h2 id="dialog-title">Calibrate your harp</h2><p>Measure a seated song card. Use millimeters from the top-left corner of the card’s bounding box.</p></div>
      <button type="button" class="icon-button" aria-label="Close calibration" @click="emit('close')"><Icon name="close" /></button>
    </div>
    <div class="field-grid three">
      <label>Profile name<input v-model="name" maxlength="100" required /></label>
      <label>Printer margin in mm<input v-model.number="margin" type="number" min="5" max="45" step="0.1" required /></label>
      <label>Insertion edge<select v-model="insertion"><option value="left">Left</option><option value="right">Right</option></select></label>
    </div>
    <label>Cut outline <span class="muted">(one x, y pair per line)</span><textarea v-model="outline" rows="4" required /></label>
    <details class="string-details">
      <summary>String positions and tuning</summary>
      <p>Enter two points on each string, left to right. List the strings from lowest to highest pitch.</p>
      <div class="table-scroll">
        <table><thead><tr><th>String</th><th>MIDI</th><th>Left x</th><th>Left y</th><th>Right x</th><th>Right y</th></tr></thead>
          <tbody><tr v-for="(row, i) in rows" :key="i">
            <th scope="row">{{ i + 1 }} · {{ pitchLabel(Number(row.pitch)) }}</th>
            <td><input v-model.number="row.pitch" type="number" min="0" max="127" :aria-label="'String ' + (i + 1) + ' MIDI pitch'" /></td>
            <td><input v-model.number="row.a.x" type="number" step="any" min="0" :aria-label="'String ' + (i + 1) + ' left x'" /></td>
            <td><input v-model.number="row.a.y" type="number" step="any" min="0" :aria-label="'String ' + (i + 1) + ' left y'" /></td>
            <td><input v-model.number="row.b.x" type="number" step="any" min="0" :aria-label="'String ' + (i + 1) + ' right x'" /></td>
            <td><input v-model.number="row.b.y" type="number" step="any" min="0" :aria-label="'String ' + (i + 1) + ' right y'" /></td>
          </tr></tbody>
        </table>
      </div>
    </details>
    <label class="checkbox-line" @input.stop><input v-model="verified" type="checkbox" /> I checked the 100 mm bar and both ends of all 15 string guides within 1 mm on my harp.</label>
    <p v-if="error" role="alert" class="alert">{{ error }}</p>
    <div class="actions">
      <button type="button" class="button secondary" @click="act('alignment')"><Icon name="print" /> Alignment test</button>
      <button type="button" class="button secondary" @click="act('download')">Export JSON</button>
      <label class="button secondary file-button">Import JSON<input type="file" accept=".json,application/json" @change="read" /></label>
      <button class="button primary" type="submit">Save profile</button>
    </div>
  </form>
</template>
