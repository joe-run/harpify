import { PDFDocument, PrintScaling, StandardFonts, rgb } from 'pdf-lib'
import type { Card } from '../layout/card.ts'

export const points = (mm: number) => mm * 72 / 25.4

const color = (hex: string) => rgb(...[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number])

export async function cardPdf(cards: Card[], showGuides: boolean): Promise<Uint8Array<ArrayBuffer>> {
  if (!cards.length) throw Error('Choose an excerpt with notes before generating a PDF.')
  const pdf = await PDFDocument.create()
  pdf.setTitle(cards[0].title)
  pdf.setCreator('Harpify')
  pdf.catalog.getOrCreateViewerPreferences().setPrintScaling(PrintScaling.None)
  const regular = await pdf.embedFont(StandardFonts.Helvetica)
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
  for (const card of cards) {
    const page = pdf.addPage([792, 612])
    const position = ({ x, y }: { x: number; y: number }) => ({ x: points(x), y: 612 - points(y) })
    for (const shape of card.shapes) {
      const current = color(shape.ink)
      if (shape.kind === 'line' && (!shape.guide || showGuides)) {
        page.drawLine({ start: position(shape.a), end: position(shape.b), color: current, thickness: points(shape.width),
          dashArray: shape.dashed ? [points(1.25), points(1)] : undefined })
      } else if (shape.kind === 'polygon') {
        shape.points.forEach((p, i) => page.drawLine({
          start: position(p), end: position(shape.points[(i + 1) % shape.points.length]),
          color: current, thickness: points(shape.width),
        }))
      } else if (shape.kind === 'dot') {
        page.drawCircle({ ...position(shape.at), size: points(shape.radius), color: current })
      } else if (shape.kind === 'text') {
        const font = shape.bold ? bold : regular
        const safe = Array.from(shape.text.replace(/●/g, '•').replace(/♯/g, '#')).map(char => {
          try { font.encodeText(char); return char } catch { return '?' }
        }).join('')
        page.drawText(safe, { ...position(shape.at), color: current, font, size: points(shape.size) })
      }
    }
  }
  return Uint8Array.from(await pdf.save())
}
