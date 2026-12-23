import { bowlHeight, RIM_R, RIM_Y, trunkCenterAt, trunkRadiusAt } from './nestSpec'
import type { PerchPoint } from './perch'

// perchable spots on the nest's rim: the woven crest, every 15 degrees —
// skips spots tucked inside the solid trunk bark where the rim overlaps the tree.
export function nestPerchPoints(): PerchPoint[] {
  const pts: PerchPoint[] = []
  const SEG = 24
  const tc = trunkCenterAt(RIM_Y)
  const tr = trunkRadiusAt(RIM_Y)
  for (let i = 0; i < SEG; i++) {
    const a = (i / SEG) * Math.PI * 2
    const x = Math.cos(a) * (RIM_R - 0.1)
    const z = Math.sin(a) * (RIM_R - 0.1)
    if (Math.hypot(x - tc[0], z - tc[2]) < tr + 0.25) continue
    pts.push({ x, y: bowlHeight(x, z) + 0.12, z })
  }
  return pts
}
