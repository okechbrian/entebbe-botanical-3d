import type { GISEdge, GISNode, GardensGISData, ZoneId } from './types';

export interface PathRoutingOptions {
  blockedEdgeIds?: ReadonlySet<string>;
  cautionEdgeIds?: ReadonlySet<string>;
}

export interface DirectedEdgeRef {
  edge: GISEdge;
  forward: boolean;
  fromNodeId: string;
  toNodeId: string;
}

export interface TurnOption {
  edgeId: string;
  forward: boolean;
  toNodeId: string;
  relativeAngleDeg: number; // -180..180: negative = left, 0 = straight, positive = right
  slot: 'left' | 'straight' | 'right' | 'uturn';
  zone: ZoneId;
  targetName?: string;
}

export class TrailGraph {
  readonly nodesById: Map<string, GISNode>;
  readonly edgesById: Map<string, GISEdge>;
  readonly adjacency: Map<string, DirectedEdgeRef[]>;

  constructor(data: GardensGISData) {
    this.nodesById = new Map(data.nodes.map((n) => [n.id, n]));
    this.edgesById = new Map(data.edges.map((e) => [e.id, e]));
    this.adjacency = new Map(data.nodes.map((n) => [n.id, []]));

    for (const edge of data.edges) {
      this.adjacency.get(edge.from)?.push({
        edge,
        forward: true,
        fromNodeId: edge.from,
        toNodeId: edge.to,
      });
      this.adjacency.get(edge.to)?.push({
        edge,
        forward: false,
        fromNodeId: edge.to,
        toNodeId: edge.from,
      });
    }
  }

  /**
   * Find the nearest graph node to a given (x, z) world coordinate, optionally filtered by zone.
   */
  findNearestNode(x: number, z: number, zone?: ZoneId): GISNode | null {
    let best: GISNode | null = null;
    let bestDist = Infinity;
    for (const n of this.nodesById.values()) {
      if (zone && n.zone !== zone) continue;
      const d = Math.hypot(n.x - x, n.z - z);
      if (d < bestDist) {
        bestDist = d;
        best = n;
      }
    }
    if (!best && zone) return this.findNearestNode(x, z);
    return best;
  }

  /**
   * Compute ordered points along a directed edge (start -> end in traversal direction).
   */
  getDirectedPoints(edgeId: string, forward: boolean): [number, number][] {
    const edge = this.edgesById.get(edgeId);
    if (!edge) return [];
    return forward ? edge.points : [...edge.points].reverse();
  }

  /**
   * A* shortest path returning the sequence of DirectedEdgeRefs from startNodeId to goalNodeId.
   * When `options.blockedEdgeIds` is supplied (e.g. flooded/unnavigable trails in rain),
   * automatically computes a dry high-ground detour and only falls back if the goal is isolated.
   */
  findShortestPath(
    startNodeId: string,
    goalNodeId: string,
    options?: PathRoutingOptions
  ): DirectedEdgeRef[] {
    if (startNodeId === goalNodeId) return [];
    const goal = this.nodesById.get(goalNodeId);
    if (!goal || !this.nodesById.has(startNodeId)) return [];

    const runAStar = (
      blocked?: ReadonlySet<string>,
      caution?: ReadonlySet<string>
    ): DirectedEdgeRef[] => {
      const open = new Set<string>([startNodeId]);
      const cameFrom = new Map<string, { prev: string; ref: DirectedEdgeRef }>();
      const gScore = new Map<string, number>([[startNodeId, 0]]);
      const fScore = new Map<string, number>([
        [
          startNodeId,
          Math.hypot(
            (this.nodesById.get(startNodeId)?.x ?? 0) - goal.x,
            (this.nodesById.get(startNodeId)?.z ?? 0) - goal.z
          ),
        ],
      ]);

      while (open.size > 0) {
        let current = '';
        let bestF = Infinity;
        for (const id of open) {
          const f = fScore.get(id) ?? Infinity;
          if (f < bestF) {
            bestF = f;
            current = id;
          }
        }
        if (!current) break;
        if (current === goalNodeId) {
          const path: DirectedEdgeRef[] = [];
          let cursor = current;
          while (cameFrom.has(cursor)) {
            const step = cameFrom.get(cursor)!;
            path.unshift(step.ref);
            cursor = step.prev;
          }
          return path;
        }

        open.delete(current);
        const curG = gScore.get(current) ?? Infinity;

        for (const ref of this.adjacency.get(current) || []) {
          if (blocked && blocked.has(ref.edge.id)) continue;
          const weight = caution && caution.has(ref.edge.id) ? 1.38 : 1.0;
          const tentativeG = curG + ref.edge.length * weight;
          if (tentativeG < (gScore.get(ref.toNodeId) ?? Infinity)) {
            cameFrom.set(ref.toNodeId, { prev: current, ref });
            gScore.set(ref.toNodeId, tentativeG);
            const nb = this.nodesById.get(ref.toNodeId)!;
            fScore.set(ref.toNodeId, tentativeG + Math.hypot(nb.x - goal.x, nb.z - goal.z));
            open.add(ref.toNodeId);
          }
        }
      }
      return [];
    };

    const primary = runAStar(options?.blockedEdgeIds, options?.cautionEdgeIds);
    if (primary.length > 0 || !options?.blockedEdgeIds || options.blockedEdgeIds.size === 0) {
      return primary;
    }
    // Fallback if destination node itself sits inside a flooded pocket
    return runAStar(undefined, options.cautionEdgeIds);
  }

  /**
   * Given an incoming edge and arrival node, classify outgoing branches as left, straight, right, or u-turn
   * relative to the runner's incoming heading.
   */
  getTurnOptions(
    arrivalNodeId: string,
    incomingEdgeId: string,
    incomingHeadingRad: number
  ): TurnOption[] {
    const refs = this.adjacency.get(arrivalNodeId) || [];
    const options: TurnOption[] = [];

    for (const ref of refs) {
      const pts = this.getDirectedPoints(ref.edge.id, ref.forward);
      if (pts.length < 2) continue;
      const dx = pts[1][0] - pts[0][0];
      const dz = pts[1][1] - pts[0][1];
      const outHeading = Math.atan2(dx, dz);

      // Signed relative angle in [-PI, PI]; in XZ (+X east, +Z south):
      // Turning left increases heading (positive cross with up? Let's compute cross product!)
      // Forward vector F = (sin(h), cos(h)), right vector R = (-cos(h), sin(h))?
      // Wait: if h=0 -> F=(0,1) (+Z south). Looking south (+Z), Left is +X (east) and Right is -X (west)!
      // Check: cross(F, Out) = F.x * Out.z - F.z * Out.x.
      // For F=(0,1) and Out=(1,0) (+X, left): cross = 0*0 - 1*1 = -1 -> negative = LEFT!
      // For F=(0,1) and Out=(-1,0) (-X, right): cross = 0*0 - 1*(-1) = +1 -> positive = RIGHT!
      const fx = Math.sin(incomingHeadingRad);
      const fz = Math.cos(incomingHeadingRad);
      const len = Math.hypot(dx, dz) || 1;
      const ox = dx / len;
      const oz = dz / len;
      const dot = Math.max(-1, Math.min(1, fx * ox + fz * oz));
      const cross = fx * oz - fz * ox;
      const relAngleDeg = (Math.atan2(cross, dot) * 180) / Math.PI;

      const isReverseOfIncoming = ref.edge.id === incomingEdgeId;
      let slot: TurnOption['slot'] = 'straight';
      if (isReverseOfIncoming && refs.length > 1) {
        slot = 'uturn';
      } else if (Math.abs(relAngleDeg) > 135) {
        slot = 'uturn';
      } else if (relAngleDeg < -28) {
        slot = 'left';
      } else if (relAngleDeg > 28) {
        slot = 'right';
      } else {
        slot = 'straight';
      }

      options.push({
        edgeId: ref.edge.id,
        forward: ref.forward,
        toNodeId: ref.toNodeId,
        relativeAngleDeg: Number(relAngleDeg.toFixed(1)),
        slot,
        zone: ref.edge.zone,
      });
    }

    return options.sort((a, b) => a.relativeAngleDeg - b.relativeAngleDeg);
  }
}
