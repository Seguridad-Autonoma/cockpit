// Approximation of the deployed Rover's legacy /cmd_vel -> UART V2 mapping.
// Only the progressive mobile joystick uses it, pending a fix at the UART boundary.
const STEERING_LIMIT_DEG = 30;
const VELOCITY_DEADBAND_MPS = 0.1;
const STATIONARY_REFERENCE_MPS = 0.75;
const UART_HEADER = 0xaa;

function hasEmbeddedHeader(speed: number, steer: number): boolean {
  const magnitude = Math.abs(speed);
  const payload = [
    UART_HEADER,
    speed < 0 ? 0x26 : 0x22,
    (-steer) & 0xff, // The real controller inverts steering before encoding.
    magnitude & 0xff,
    magnitude >> 8,
    0
  ];
  if (payload.slice(1).includes(UART_HEADER)) return true;

  let crc = 0;
  for (const byte of payload) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      crc = ((crc << 1) ^ ((crc & 0x80) ? 0x31 : 0)) & 0xff;
    }
  }
  return crc === UART_HEADER;
}

export function adjustLegacyManualUart(linearMps: number, effectiveSteerDeg: number) {
  const speed = Math.abs(linearMps) < VELOCITY_DEADBAND_MPS
    ? 0 : Math.round(Math.max(-1.30, Math.min(4, linearMps)) * 100);
  const steer = Math.round(Math.max(-1, Math.min(1, effectiveSteerDeg / STEERING_LIMIT_DEG)) * 100);
  const nextSpeed = Math.abs(speed) > 10 ? speed - Math.sign(speed) : speed;
  const nextSteer = steer - Math.sign(steer);

  for (const [candidateSpeed, candidateSteer] of [[speed, steer], [speed, nextSteer], [nextSpeed, steer], [nextSpeed, nextSteer]]) {
    if (!hasEmbeddedHeader(candidateSpeed, candidateSteer)) {
      const linear = candidateSpeed / 100;
      return {
        linear,
        steeringAngleDeg: (candidateSteer / 100) * STEERING_LIMIT_DEG,
        steeringReferenceMps: Math.abs(linear) <= VELOCITY_DEADBAND_MPS ? STATIONARY_REFERENCE_MPS : linear
      };
    }
  }
  return { linear: 0, steeringAngleDeg: 0, steeringReferenceMps: STATIONARY_REFERENCE_MPS };
}
