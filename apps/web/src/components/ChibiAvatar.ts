import * as THREE from "three";

export interface ChibiData {
  id: string;
  name: string;
  hair_color: string;
  outfit_color: string;
  accent_color: string;
  accessory: string;
}

export class ChibiAvatar {
  readonly group: THREE.Group;
  private meshMap = new Map<string, THREE.Mesh>();
  private time = 0;
  private isMoving = false;
  private moveDir = new THREE.Vector3();

  constructor(public data: ChibiData) {
    const g = new THREE.Group();
    this.group = g;
    this.group.position.y = 0.9;

    const skin = new THREE.MeshStandardMaterial({ color: 0xffdbac, roughness: 0.6 });
    const hair = new THREE.MeshStandardMaterial({ color: new THREE.Color(data.hair_color), roughness: 0.4 });
    const outfit = new THREE.MeshStandardMaterial({ color: new THREE.Color(data.outfit_color), roughness: 0.5, metalness: 0.25 });
    const accent = new THREE.MeshStandardMaterial({ color: new THREE.Color(data.accent_color), roughness: 0.3, metalness: 0.6, emissive: new THREE.Color(data.accent_color), emissiveIntensity: 0.5 });

    // Head
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 24), skin);
    head.position.y = 0.05;
    g.add(head);
    this.meshMap.set("head", head);

    // Hair (capsule around head)
    const hairGeo = new THREE.SphereGeometry(0.46, 24, 24);
    const hairMesh = new THREE.Mesh(hairGeo, hair);
    hairMesh.position.y = 0.02;
    hairMesh.scale.set(1, 0.9, 1);
    g.add(hairMesh);
    this.meshMap.set("hair", hairMesh);

    // Face accent (visors/glasses hint)
    const face = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.18, 0.12), accent);
    face.position.set(0, 0.02, 0.43);
    g.add(face);
    this.meshMap.set("face", face);

    // Body
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.75, 0.42), outfit);
    body.position.y = -0.55;
    g.add(body);
    this.meshMap.set("body", body);

    // Arms
    const armGeo = new THREE.CylinderGeometry(0.13, 0.13, 0.55, 12);
    const lArm = new THREE.Mesh(armGeo, outfit);
    lArm.position.set(-0.38, -0.55, 0); lArm.rotation.z = 0.25;
    g.add(lArm);
    this.meshMap.set("lArm", lArm);
    const rArm = new THREE.Mesh(armGeo, outfit);
    rArm.position.set(0.38, -0.55, 0); rArm.rotation.z = -0.25;
    g.add(rArm);
    this.meshMap.set("rArm", rArm);

    // Hands
    const handGeo = new THREE.SphereGeometry(0.14, 12, 12);
    const lHand = new THREE.Mesh(handGeo, skin);
    lHand.position.set(-0.5, -0.95, 0);
    g.add(lHand);
    this.meshMap.set("lHand", lHand);
    const rHand = new THREE.Mesh(handGeo, skin);
    rHand.position.set(0.5, -0.95, 0);
    g.add(rHand);
    this.meshMap.set("rHand", rHand);

    // Legs
    const legGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.6, 12);
    const lLeg = new THREE.Mesh(legGeo, outfit);
    lLeg.position.set(-0.16, -1.1, 0);
    g.add(lLeg);
    this.meshMap.set("lLeg", lLeg);
    const rLeg = new THREE.Mesh(legGeo, outfit);
    rLeg.position.set(0.16, -1.1, 0);
    g.add(rLeg);
    this.meshMap.set("rLeg", rLeg);

    // Feet
    const footGeo = new THREE.BoxGeometry(0.3, 0.12, 0.5);
    const lFoot = new THREE.Mesh(footGeo, accent);
    lFoot.position.set(-0.16, -1.45, 0.1);
    g.add(lFoot);
    this.meshMap.set("lFoot", lFoot);
    const rFoot = new THREE.Mesh(footGeo, accent);
    rFoot.position.set(0.16, -1.45, 0.1);
    g.add(rFoot);
    this.meshMap.set("rFoot", rFoot);

    // Accessory
    this.addAccessory(data.accessory, accent, hair);
  }

  private addAccessory(type: string, accent: THREE.MeshStandardMaterial, hair: THREE.MeshStandardMaterial) {
    const g = this.group;
    if (type === "headphones") {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.04, 8, 24, Math.PI), accent);
      band.position.y = 0.02; band.rotation.x = Math.PI / 2;
      g.add(band);
      this.meshMap.set("accessory", band);
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.3, 12), accent);
      cup.position.set(-0.4, 0.0, 0.38); cup.rotation.z = 0.4; g.add(cup);
      this.meshMap.set("accL", cup);
      const cup2 = cup.clone(); cup2.position.set(0.4, 0.0, 0.38); cup2.rotation.z = -0.4; g.add(cup2);
      this.meshMap.set("accR", cup2);
    } else if (type === "visor") {
      const vis = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.14, 0.1), accent);
      vis.position.set(0, 0.12, 0.46); g.add(vis);
      this.meshMap.set("accessory", vis);
    } else if (type === "chain") {
      const chain = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.025, 8, 24), accent);
      chain.position.y = -0.25; chain.rotation.x = Math.PI / 2; g.add(chain);
      this.meshMap.set("accessory", chain);
    } else if (type === "mic") {
      const mic = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.22, 10), accent);
      mic.position.set(0.35, 0.0, 0.42); mic.rotation.z = 0.5; g.add(mic);
      this.meshMap.set("accessory", mic);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 10), new THREE.MeshStandardMaterial({ color: 0xff0000 }));
      ball.position.set(0.35, 0.13, 0.42); g.add(ball);
      this.meshMap.set("accMic", ball);
    } else if (type === "glasses") {
      const gl = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.09, 0.08), accent);
      gl.position.set(0, 0.04, 0.45); g.add(gl);
      this.meshMap.set("accessory", gl);
    } else if (type === "gloves") {
      const glL = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 12), new THREE.MeshStandardMaterial({ color: new THREE.Color(this.data.accent_color) }));
      glL.position.set(-0.5, -0.92, 0); g.add(glL);
      this.meshMap.set("accL", glL);
      const glR = glL.clone(); glR.position.set(0.5, -0.92, 0); g.add(glR);
      this.meshMap.set("accR", glR);
    }
  }

  setMoving(moving: boolean, dir: THREE.Vector3) {
    this.isMoving = moving;
    this.moveDir.copy(dir);
  }

  update(dt: number) {
    this.time += dt;
    const speed = this.isMoving ? 5 : 1.6;
    const amp = this.isMoving ? 0.12 : 0.04;
    const bob = Math.sin(this.time * speed) * amp;

    // Body bob
    const body = this.meshMap.get("body");
    if (body) body.position.y = -0.55 + bob;

    if (this.isMoving) {
      // Walk: swing arms/legs opposite
      const phase = Math.sin(this.time * 7);
      const swing = 0.7;
      const lArm = this.meshMap.get("lArm"); const rArm = this.meshMap.get("rArm");
      const lLeg = this.meshMap.get("lLeg"); const rLeg = this.meshMap.get("rLeg");
      if (lArm) lArm.rotation.z = 0.25 + phase * swing;
      if (rArm) rArm.rotation.z = -0.25 - phase * swing;
      if (lLeg) lLeg.rotation.x = phase * 0.9;
      if (rLeg) rLeg.rotation.x = -phase * 0.9;
      const lFoot = this.meshMap.get("lFoot"); const rFoot = this.meshMap.get("rFoot");
      if (lFoot) lFoot.rotation.x = phase * 0.9;
      if (rFoot) rFoot.rotation.x = -phase * 0.9;
    } else {
      const idle = Math.sin(this.time * 2) * 0.06;
      const lArm = this.meshMap.get("lArm"); const rArm = this.meshMap.get("rArm");
      const lLeg = this.meshMap.get("lLeg"); const rLeg = this.meshMap.get("rLeg");
      if (lArm) lArm.rotation.z = 0.25 + idle;
      if (rArm) rArm.rotation.z = -0.25 - idle;
      if (lLeg) lLeg.rotation.x = 0;
      if (rLeg) rLeg.rotation.x = 0;
      const lFoot = this.meshMap.get("lFoot"); const rFoot = this.meshMap.get("rFoot");
      if (lFoot) lFoot.rotation.x = 0;
      if (rFoot) rFoot.rotation.x = 0;
    }

    // Face toward movement direction when moving
    if (this.isMoving && this.moveDir.lengthSq() > 0.0001) {
      const target = Math.atan2(this.moveDir.x, this.moveDir.z);
      this.group.rotation.y = THREE.MathUtils.lerp(this.group.rotation.y, target, 0.15);
    }
  }

  setPosition(x: number, y: number, z: number) {
    this.group.position.set(x, y + 0.9, z);
  }
}
