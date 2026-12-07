/*
This file holds the looks of water and glass on the 3D lab tables. Water refracts with the index 1.333 (transmission of
three.js: what is behind it is bent and a little tinted, like real water in a glass), reflects the room at its surface and
is nearly colourless. Glass is thin and clear: it is almost invisible face on and shows at its edges, where light meets
it at a grazing angle (the Fresnel law: the reflectance grows toward grazing angles), so the shape of a vase is seen
without hiding the water behind it.
Edit this file when water or glass should look different.
Copy a material from here for a new liquid (oil: a higher index, a yellow tint) or another glass.
*/

import * as THREE from "three";

/** Water: clear, refracting (n = 1.333), with a faint blue-green tint that grows with the depth it is seen through. */
export function waterMaterial(options: { clip?: THREE.Plane[]; thickness?: number }): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 0,
    roughness: 0.03,
    transmission: 1,
    ior: 1.333,
    thickness: options.thickness ?? 0.02,
    attenuationColor: new THREE.Color(0x8fd0dd),
    attenuationDistance: 0.09,
    specularIntensity: 1,
    envMapIntensity: 1.2,
    side: THREE.DoubleSide,
    clippingPlanes: options.clip ?? null,
  });
}

/**
Thin clear glass: a little opacity face on, much more at grazing angles (Schlick's approximation of the Fresnel
reflectance, (1 − cos θ)⁵), and a clear coat for the bright reflections of the room.
*/
export function glassMaterial(side: THREE.Side, tint = 0xeef8ff, opacity = 0.12): THREE.MeshPhysicalMaterial {
  const material = new THREE.MeshPhysicalMaterial({
    color: tint,
    roughness: 0.03,
    metalness: 0,
    transparent: true,
    opacity,
    ior: 1.5,
    envMapIntensity: 1.6,
    clearcoat: 1,
    clearcoatRoughness: 0.02,
    depthWrite: false,
    side,
  });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      `float grazing = 1.0 - saturate(abs(dot(normalize(geometryNormal), normalize(geometryViewDir))));
      diffuseColor.a = mix(diffuseColor.a, 0.7, pow(grazing, 5.0));
      #include <opaque_fragment>`,
    );
  };
  material.customProgramCacheKey = () => "fresnel-glass";
  return material;
}

/**
A thin falling stream or a drop: too thin to show refraction, it is seen by its bright reflections and a little of the
light it lets through, as a real stream of water is.
*/
export function streamMaterial(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 0,
    roughness: 0.05,
    transmission: 0.92,
    ior: 1.333,
    thickness: 0.003,
    attenuationColor: new THREE.Color(0x8fd0dd),
    attenuationDistance: 0.05,
    specularIntensity: 1,
    envMapIntensity: 1.4,
  });
}
