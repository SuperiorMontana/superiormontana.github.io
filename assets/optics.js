(() => {
  "use strict";

  if (!CSS.supports("backdrop-filter", "url(#glass-optics)")) return;

  const portfolio = document.querySelector(".portfolio");
  const defs = document.getElementById("glass-optics");
  const svgNamespace = "http://www.w3.org/2000/svg";
  const surfaces = new Map();
  const pendingFields = new Map();

  function svgElement(tag, attributes) {
    const element = document.createElementNS(svgNamespace, tag);
    for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
    return element;
  }

  function loadField(url) {
    if (!pendingFields.has(url)) {
      const image = new Image();
      image.src = url;
      pendingFields.set(url, image.decode());
    }
    return pendingFields.get(url);
  }

  function addBend(filter, depth, result) {
    const node = svgElement("feDisplacementMap", {
      in: "SourceGraphic", in2: "normal", scale: 0,
      xChannelSelector: "R", yChannelSelector: "G", result
    });
    filter.append(node);
    return { node, depth };
  }

  function addRefraction(filter, depth, dispersion) {
    if (!dispersion) return [addBend(filter, depth, "refraction")];

    // Sample the color channels along the same surface normals. The flat
    // interior of the map is neutral, so only the bevel separates colors.
    const bends = [depth - dispersion, depth, depth + dispersion].map((distance, channel) => {
      const sample = `sample-${channel}`;
      const bend = addBend(filter, distance, sample);
      const values = Array(20).fill(0);
      values[channel * 6] = 1;
      values[18] = 1;
      filter.append(svgElement("feColorMatrix", {
        in: sample, type: "matrix", values: values.join(" "), result: `channel-${channel}`
      }));
      return bend;
    });
    filter.append(
      svgElement("feComposite", {
        in: "channel-0", in2: "channel-1", operator: "arithmetic", k2: 1, k3: 1, result: "red-green"
      }),
      svgElement("feComposite", {
        in: "red-green", in2: "channel-2", operator: "arithmetic", k2: 1, k3: 1
      })
    );
    return bends;
  }

  const resize = new ResizeObserver(entries => {
    const designScale = portfolio.clientWidth / 3320;
    for (const { target, contentRect } of entries) {
      const { width, height } = contentRect;
      if (!width || !height) continue;

      const { field, bends } = surfaces.get(target);
      field.setAttribute("width", width);
      field.setAttribute("height", height);
      for (const { node, depth } of bends) node.setAttribute("scale", 2 * depth * designScale);
      target.dataset.opticsReady = "";
    }
  });

  const upcoming = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;

      upcoming.unobserve(target);
      const { field, url } = surfaces.get(target);
      loadField(url).then(() => {
        field.setAttribute("href", url);
        resize.observe(target);
      }).catch(() => {
        // The CSS glass material still works if the displacement texture is unavailable.
      });
    }
  }, { rootMargin: "200px 0px" });

  const glass = portfolio.querySelectorAll(".glass-material[data-glass-field]");
  for (const [index, surface] of glass.entries()) {
    const id = `glass-optics-${index + 1}`;
    const filter = svgElement("filter", {
      id, x: "0%", y: "0%", width: "100%", height: "100%",
      filterUnits: "objectBoundingBox",
      primitiveUnits: "userSpaceOnUse",
      "color-interpolation-filters": "sRGB"
    });
    const field = svgElement("feImage", { x: 0, y: 0, preserveAspectRatio: "none", result: "normal" });
    filter.append(field);
    const depth = Number(surface.dataset.glassDepth);
    const dispersion = Number(surface.dataset.glassDispersion || 0);
    const bends = addRefraction(filter, depth, dispersion);
    defs.append(filter);
    surface.style.setProperty("--glass-optics", `url(#${id})`);
    surfaces.set(surface, {
      field, bends,
      url: new URL(surface.dataset.glassField, document.baseURI).href
    });
    upcoming.observe(surface);
  }
})();
