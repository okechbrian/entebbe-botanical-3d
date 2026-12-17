/**
 * Lightweight 2D Constant-Velocity Kalman Filter for stabilizing noisy 1Hz mobile phone GPS
 * in local ENU meters under dense tropical forest canopy (e.g., Entebbe Tarzan Rainforest).
 *
 * State vector: [x, z, vx, vz]
 */
export interface KalmanEstimate {
  x: number;
  z: number;
  vx: number;
  vz: number;
  speedMetersPerSec: number;
  headingRad: number | null;
}

export class KalmanGPSFilter {
  private initialized = false;
  private x = 0;
  private z = 0;
  private vx = 0;
  private vz = 0;
  // Diagonal covariance approximation (position variance, velocity variance)
  private pPos = 25;
  private pVel = 4;
  private readonly processNoisePos: number;
  private readonly processNoiseVel: number;

  constructor(processNoisePos = 0.45, processNoiseVel = 0.85) {
    this.processNoisePos = processNoisePos;
    this.processNoiseVel = processNoiseVel;
  }

  reset() {
    this.initialized = false;
    this.x = 0;
    this.z = 0;
    this.vx = 0;
    this.vz = 0;
    this.pPos = 25;
    this.pVel = 4;
  }

  isInitialized(): boolean {
    return this.initialized;
  }

  /**
   * Coast smoothly forward between 1Hz GPS packets using estimated walking velocity.
   */
  predict(dtSec: number): KalmanEstimate {
    const dt = Math.max(0, Math.min(3, dtSec));
    if (this.initialized && dt > 0) {
      this.x += this.vx * dt;
      this.z += this.vz * dt;
      // Gently damp velocity if no fresh fix arrives so coasting doesn't overshoot indefinitely
      const drag = Math.exp(-0.45 * dt);
      this.vx *= drag;
      this.vz *= drag;
      this.pPos += this.pVel * dt * dt + this.processNoisePos * dt;
      this.pVel += this.processNoiseVel * dt;
    }
    return this.getState();
  }

  /**
   * Incorporate a new raw phone GPS measurement (x, z in meters) with reported horizontal accuracy (m).
   */
  update(measX: number, measZ: number, accuracyMeters: number, dtSec: number): KalmanEstimate {
    const safeAcc = Math.max(2.5, Math.min(80, accuracyMeters || 12));
    if (!this.initialized) {
      this.initialized = true;
      this.x = measX;
      this.z = measZ;
      this.vx = 0;
      this.vz = 0;
      this.pPos = safeAcc * safeAcc * 0.25;
      this.pVel = 2.0;
      return this.getState();
    }

    const dt = Math.max(0.05, Math.min(8, dtSec));
    // 1. Predict step
    const predX = this.x + this.vx * dt;
    const predZ = this.z + this.vz * dt;
    const predP = this.pPos + this.pVel * dt * dt + this.processNoisePos * dt;

    // 2. Innovation (measurement residual)
    const innX = measX - predX;
    const innZ = measZ - predZ;
    const jumpDist = Math.hypot(innX, innZ);

    // Reject impossible canopy multipath spikes (> 65m instant teleport when accuracy is poor)
    if (jumpDist > 65 && safeAcc > 18) {
      return this.predict(dt);
    }

    // 3. Measurement variance R scaled by accuracy^2
    const r = safeAcc * safeAcc;
    const kPos = predP / (predP + r);
    const kVel = Math.min(0.65, kPos / Math.max(0.4, dt));

    this.x = predX + kPos * innX;
    this.z = predZ + kPos * innZ;

    // Clamp walking/jogging velocity to realistic park range (<= 6.5 m/s)
    const rawVx = this.vx + kVel * innX;
    const rawVz = this.vz + kVel * innZ;
    const speed = Math.hypot(rawVx, rawVz);
    if (speed > 6.5) {
      const s = 6.5 / speed;
      this.vx = rawVx * s;
      this.vz = rawVz * s;
    } else {
      this.vx = rawVx;
      this.vz = rawVz;
    }

    this.pPos = (1 - kPos) * predP;
    this.pVel = Math.max(0.15, (1 - kVel * 0.35) * (this.pVel + this.processNoiseVel * dt));

    return this.getState();
  }

  getState(): KalmanEstimate {
    const speed = Math.hypot(this.vx, this.vz);
    return {
      x: this.x,
      z: this.z,
      vx: this.vx,
      vz: this.vz,
      speedMetersPerSec: speed,
      headingRad: speed > 0.35 ? Math.atan2(this.vx, this.vz) : null,
    };
  }
}
