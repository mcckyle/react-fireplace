//Filename: HeatRefraction.jsx
//Author: Kyle McColgan
//Date: 24 December 2026
//Description: This file contains the WebGL component for the React Fireplace project.

import { useEffect, useRef } from "react";
import * as THREE from "three";

export default function HeatRefraction()
{
    const mountRef = useRef(null);

    useEffect(() =>
    {
        const container = mountRef.current;

        if (!container)
        {
            return undefined;
        }

        //Scene Setup.
        const room = container.closest(".room");
        const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
        const initialWidth = container.clientWidth;
        const initialHeight = container.clientHeight;

        if ((!initialWidth) || (!initialHeight))
        {
            return undefined;
        }

        const scene = new THREE.Scene();
        const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

        //Renderer.
        const renderer = new THREE.WebGLRenderer({
            alpha: true,
            antialias: false,
            depth: false,
            stencil: false,
            powerPreference: "low-power",
        });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
        renderer.setSize(initialWidth, initialHeight);
        renderer.setClearColor(0x000000, 0);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        container.appendChild(renderer.domElement);

        //Shader Uniforms.
        const uniforms = {
            uTime: { value: 0 },
            uHeat: { value: 0.8 },
        };

        //Heat distortion shader.
        const material = new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            depthTest: false,
            uniforms,
            vertexShader: `
              varying vec2 vUv;
              void main()
              {
                  vUv = uv;
                  gl_Position = vec4(position, 1.0);
              }
            `,
            fragmentShader: `
              precision highp float;

              uniform float uTime;
              uniform float uHeat;
              varying vec2 vUv;

              /* Hash. */
              float hash(vec2 p)
              {
                  p = fract(p * vec2(234.34, 435.345));
                  p += dot(p, p + 34.23);
                  return fract(p.x * p.y);
              }

              /* Value Noise. */
              float noise(vec2 p)
              {
                  vec2 i = floor(p);
                  vec2 f = fract(p);
                  vec2 u = f * f * (3.0 - 2.0 * f);

                  float a = hash(i);
                  float b = hash(i + vec2(1.0, 0.0));
                  float c = hash(i + vec2(0.0, 1.0));
                  float d = hash(i + vec2(1.0, 1.0));

                  return mix(
                      mix(a, b, u.x),
                      mix(c, d, u.x),
                      u.y
                  );
              }

              /* Fractal Brownian Motion. */
              float fbm(vec2 p)
              {
                float value = 0.0;
                float amplitude = 0.5;
                for (int i = 0; i < 4; i++)
                {
                    value += noise(p) * amplitude;
                    p *= 2.0;
                    amplitude *= 0.5;
                }
                return value;
              }

              /* Main. */
              void main()
              {
                  vec2 uv = vUv;
                  float time = uTime;

                  float horizontalMask = smoothstep(0.0, 0.82, 1.0 - abs(uv.x - 0.5) * 1.65);
                  float lowerMask = smoothstep(0.12, 0.32, uv.y);
                  float upperMask = 1.0 - smoothstep(0.66, 0.94, uv.y);

                  float mask = horizontalMask * lowerMask * upperMask;

                  vec2 flow = vec2(
                      fbm(uv * vec2(2.8, 3.6) - vec2(0.0, time * 0.24)),
                      fbm(uv * vec2(2.2, 4.2) + vec2(time * 0.12, -time * 0.20))
                  );

                  float heat = fbm(
                      uv * vec2(7.0, 9.0) +
                      (flow - 0.5) * 2.4 -
                      vec2(0.0, time * 0.45)
                  );
                  float turbulence = abs(heat - 0.5);
                  float shimmer = smoothstep(0.055, 0.31, turbulence);
                  float alpha = shimmer * mask * uHeat * 0.065;

                  vec3 color = mix(
                    vec3(1.0, 0.34, 0.10),
                    vec3(1.0, 0.72, 0.36),
                    smoothstep(0.12, 0.38, turbulence)
                  );
                  gl_FragColor = vec4(color, alpha);
              }
            `,
        });

        //Fullscreen Quad.
        const geometry = new THREE.PlaneGeometry(2, 2);
        const quad = new THREE.Mesh(geometry, material);
        scene.add(quad);

        //Animation.
        let frameId = null;
        let lastHeatUpdate = 0;
        const render = (time) =>
        {
            uniforms.uTime.value = time * 0.001;
            if ((room) && (lastHeatUpdate >= 100))
            {
                const computed = getComputedStyle(room);
                const intensity = parseFloat(computed.getPropertyValue("--intensity"));
                const heat = parseFloat(computed.getPropertyValue("--heat"));

                if ((Number.isFinite(intensity)) && (Number.isFinite(heat)))
                {
                    uniforms.uHeat.value = intensity * heat;
                }

                lastHeatUpdate = time;
            }
            renderer.render(scene, camera);
        };

        const animate = (time) =>
        {
            if ((document.hidden) || (motionPreference.matches))
            {
                frameId = null;
                return;
            }
            render(time);
            frameId = requestAnimationFrame(animate);
        };

        const resume = () =>
        {
            if ((!document.hidden) && (!motionPreference.matches) && (frameId === null))
            {
                frameId = requestAnimationFrame(animate);
            }
        };

        const stop = () =>
        {
            if (frameId !== null)
            {
                cancelAnimationFrame(frameId);
                frameId = null;
            }
        };

        const handleMotionPreference = () =>
        {
            stop();

            if (motionPreference.matches)
            {
                uniforms.uTime.value = 0;
                render(0);
            }
            else
            {
                resume();
            }
        };

        //Resize.
        const resizeObserver = new ResizeObserver(() =>
        {
            const width = container.clientWidth;
            const height = container.clientHeight;

            if ((!width) || (!height))
            {
                return;
            }
            renderer.setSize(width, height);
            render(uniforms.uTime.value * 1000);
        });

        resizeObserver.observe(container);
        document.addEventListener("visibilitychange", resume);
        motionPreference.addEventListener("change", handleMotionPreference);

        //Render immediately.
        handleMotionPreference();

        //Cleanup.
        return () =>
        {
            stop();
            resizeObserver.disconnect();
            document.removeEventListener("visibilitychange", resume);
            motionPreference.removeEventListener("change", handleMotionPreference);
            scene.remove(quad);
            geometry.dispose();
            material.dispose();
            renderer.dispose();
            renderer.domElement.remove();
        };
    }, []);

    return <div ref={mountRef} className="heat-webgl" aria-hidden />;
}
