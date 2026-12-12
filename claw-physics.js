import { MathUtils, Matrix4, Vector3 } from 'three';

export const GRAVITY = 5.8;

export function makePrizePhysics(size,floor,sideChute = true) {
  const moving = new Map();
  const basis = new Matrix4();
  const bounds = new Vector3();

  function release(prize,dx,dz) {
    const distance = Math.hypot(dx,dz) || 1;
    const directionX = dx/distance;
    const directionZ = dz/distance;
    moving.set(prize,{
      velocity:new Vector3(directionX*.16,.035,directionZ*.16),
      spin:new Vector3(directionZ*4,1.1,-directionX*4)
    });
  }

  function extents(cube) {
    const m = basis.makeRotationFromQuaternion(cube.quaternion).elements;
    return bounds.set(
      Math.abs(m[0])+Math.abs(m[4])+Math.abs(m[8]),
      Math.abs(m[1])+Math.abs(m[5])+Math.abs(m[9]),
      Math.abs(m[2])+Math.abs(m[6])+Math.abs(m[10])
    ).multiplyScalar(size/2);
  }

  function step(dt,prizes) {
    if (!moving.size || dt <= 0) return false;
    const substeps = Math.ceil(dt*90);
    const tick = dt/substeps;
    for (const [prize,{velocity,spin}] of moving) {
      const {cube} = prize;
      for (let substep=0;substep<substeps;substep++) {
        velocity.y -= GRAVITY*tick;
        cube.position.addScaledVector(velocity,tick);
        cube.rotation.x += spin.x*tick;
        cube.rotation.y += spin.y*tick;
        cube.rotation.z += spin.z*tick;
        const extent = extents(cube);
        const minX = -.506+extent.x, maxX = .506-extent.x;
        const minZ = (sideChute ? -.295 : -.55)+extent.z, maxZ = .372-extent.z;
        const p = cube.position;
        if (p.x < minX || p.x > maxX) {
          p.x = MathUtils.clamp(p.x,minX,maxX);
          velocity.x *= -.36;
        }
        if (p.z < minZ || p.z > maxZ) {
          p.z = MathUtils.clamp(p.z,minZ,maxZ);
          velocity.z *= -.36;
        }
        if (sideChute && p.y < 1.05+extent.y && p.x < -.207+extent.x && p.z > .169-extent.z) {
          if (-.207+extent.x-p.x < p.z-.169+extent.z) {
            p.x = -.207+extent.x;
            velocity.x = Math.abs(velocity.x)*.35;
          } else {
            p.z = .169-extent.z;
            velocity.z = -Math.abs(velocity.z)*.35;
          }
        }
        for (const other of prizes) {
          if (other === prize || other.won || moving.has(other)) continue;
          const offsetX = p.x-other.cube.position.x;
          const offsetZ = p.z-other.cube.position.z;
          const overlapX = extent.x+size/2-Math.abs(offsetX);
          const overlapZ = extent.z+size/2-Math.abs(offsetZ);
          if (overlapX <= 0 || overlapZ <= 0 ||
              Math.abs(p.y-other.cube.position.y) > extent.y+size/2) continue;
          if (overlapX < overlapZ) {
            const sign = Math.sign(offsetX) || 1;
            p.x += sign*overlapX;
            velocity.x = sign*Math.abs(velocity.x)*.34;
          } else {
            const sign = Math.sign(offsetZ) || 1;
            p.z += sign*overlapZ;
            velocity.z = sign*Math.abs(velocity.z)*.34;
          }
        }
        if (p.y-extent.y > floor) continue;
        p.y = floor+extent.y;
        const impact = Math.abs(velocity.y);
        velocity.y = impact > .32 ? impact*.28 : 0;
        velocity.x *= .83;
        velocity.z *= .83;
        spin.multiplyScalar(.65);
        cube.rotation.x = MathUtils.damp(cube.rotation.x,0,22,tick);
        cube.rotation.z = MathUtils.damp(cube.rotation.z,0,22,tick);
        if (velocity.lengthSq() < .001 && spin.lengthSq() < .002 &&
            Math.abs(cube.rotation.x)+Math.abs(cube.rotation.z) < .035) {
          cube.rotation.set(0,cube.rotation.y,0);
          p.y = floor+size/2;
          moving.delete(prize);
          break;
        }
      }
    }
    return true;
  }

  return {release,step,clear:() => moving.clear(),isMoving:prize => moving.has(prize)};
}

