import { Box3, Quaternion, Triangle, Vector3 } from 'three';

// Use the exported prong triangles in each prize's local frame.
export function makeJawContact(jaws,axes,prizes,size) {
  const triangles = jaws.map(jaw => {
    const mesh = jaw.children[0];
    mesh.updateMatrix();
    const position = mesh.geometry.getAttribute('position');
    const index = mesh.geometry.index;
    const points = Array.from({length:position.count},(_, i) =>
      new Vector3().fromBufferAttribute(position,i).applyMatrix4(mesh.matrix)
    );
    return Array.from({length:(index?.count ?? points.length)/3},(_, i) => {
      const at = i*3;
      return [0,1,2].map(j => points[index ? index.getX(at+j) : at+j]);
    });
  });
  const half = size/2+.0015;
  const box = new Box3(new Vector3(-half,-half,-half),new Vector3(half,half,half));
  const inverse = new Quaternion();
  const tri = new Triangle();
  const rotation = new Quaternion();

  function blocked(index,angle,x,y,z,only) {
    rotation.setFromAxisAngle(axes[index],angle);
    const pivot = jaws[index].position;
    const px = x+pivot.x, py = y+pivot.y, pz = z+pivot.z;
    function transform(out,point,center) {
      out.copy(point).applyQuaternion(rotation);
      out.x += px-center.x;
      out.y += py-center.y;
      out.z += pz-center.z;
      out.applyQuaternion(inverse);
    }
    for (const prize of only ? [only] : prizes) {
      if (prize.won) continue;
      const {position,quaternion} = prize.cube;
      if (Math.abs(position.x-px) > .22 || Math.abs(position.z-pz) > .15 ||
          Math.abs(position.y-py) > .29) continue;
      inverse.copy(quaternion).invert();
      for (const [a,b,c] of triangles[index]) {
        transform(tri.a,a,position);
        transform(tri.b,b,position);
        transform(tri.c,c,position);
        if (box.intersectsTriangle(tri)) return true;
      }
    }
    return false;
  }

  function limit(from,to,isBlocked,segments=1) {
    let free = from;
    let stop = to;
    for (let step=1;step<=segments;step++) {
      stop = from+(to-from)*step/segments;
      if (isBlocked(stop)) break;
      free = stop;
      if (step === segments) return to;
    }
    for (let i=0;i<8;i++) {
      const halfway = (free+stop)/2;
      if (isBlocked(halfway)) stop = halfway;
      else free = halfway;
    }
    return free;
  }

  return {blocked,limit};
}


