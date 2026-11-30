
figma.showUI(__html__, {
  width: 360,
  height: 520,
  themeColors: true
});

let collections = [];
let variables = [];

function getGroup(name) {
  const index = name.indexOf("/");
  if (index === -1) return null;

  return {
    group: name.slice(0, index),
    colorName: name.slice(index + 1)
  };
}

// Resolve the actual color value for the palette preview.
// Variables can contain direct RGBA values or aliases to other variables.
async function getVariableColor(variable, collection, visited = new Set()) {
  if (!variable || visited.has(variable.id)) return null;
  visited.add(variable.id);

  const valuesByMode = variable.valuesByMode || {};
  let modeId = collection?.defaultModeId;
  if (modeId == null || valuesByMode[modeId] === undefined) {
    modeId = Object.keys(valuesByMode)[0];
  }
  if (modeId == null) return null;

  const value = valuesByMode[modeId];
  if (!value) return null;

  if (value.type === "VARIABLE_ALIAS") {
    const alias = await figma.variables.getVariableByIdAsync(value.id);
    if (!alias) return null;
    const aliasCollection = collections.find(
      item => item.id === alias.variableCollectionId
    ) || collection;
    return getVariableColor(alias, aliasCollection, visited);
  }

  if (typeof value.r === "number" &&
      typeof value.g === "number" &&
      typeof value.b === "number") {
    return {
      r: value.r,
      g: value.g,
      b: value.b,
      a: typeof value.a === "number" ? value.a : 1
    };
  }

  return null;
}

async function loadData() {
  collections =
    await figma.variables.getLocalVariableCollectionsAsync();

  variables =
    await figma.variables.getLocalVariablesAsync("COLOR");

  const groupsByCollection = {};

  for (const collection of collections) {
    const ids = new Set(collection.variableIds);
    const groups = new Map();

    for (const variable of variables) {
      if (!ids.has(variable.id)) continue;

      const parsed = getGroup(variable.name);
      if (!parsed) continue;

      if (!groups.has(parsed.group)) groups.set(parsed.group, []);
      const color = await getVariableColor(variable, collection, new Set());
      if (color) groups.get(parsed.group).push(color);
    }

    groupsByCollection[collection.id] =
      Array.from(groups.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([name, colors]) => ({ name, colors }));
  }

  figma.ui.postMessage({
    type: "loaded",
    collections: collections.map(c => ({
      id: c.id,
      name: c.name
    })),
    groupsByCollection
  });
}

function getAllNodes(selection) {
  const result = [];
  const visited = new Set();

  function walk(node) {
    if (visited.has(node.id)) return;
    visited.add(node.id);
    result.push(node);

    if ("children" in node) {
      node.children.forEach(walk);
    }
  }

  selection.forEach(walk);
  return result;
}

// Переименовываем только непосредственно выделенные контейнеры,
// внутри которых действительно произошла хотя бы одна замена.
function renameSelectedNode(node, fromGroup, toGroup) {
  let name = node.name;
  const oldSuffix = `-${fromGroup}`;
  const newSuffix = `-${toGroup}`;

  if (name.endsWith(newSuffix)) {
    return { renamed: false, name };
  }

  if (name.endsWith(oldSuffix)) {
    name = name.slice(0, -oldSuffix.length);
  }

  const newName = `${name}${newSuffix}`;
  node.name = newName;
  return { renamed: true, name: newName };
}

function getDescendantIds(root) {
  const ids = new Set();
  function walk(node) {
    if (ids.has(node.id)) return;
    ids.add(node.id);
    if ("children" in node) node.children.forEach(walk);
  }
  walk(root);
  return ids;
}

function isRenameableContainer(node) {
  return node.type === "FRAME" ||
    node.type === "COMPONENT" ||
    node.type === "INSTANCE";
}

function replaceBinding(boundVariables, sourceIds, targetByName) {
  const oldId = boundVariables?.color?.id;

  if (!oldId || !sourceIds.has(oldId)) return null;

  const colorName = sourceIds.get(oldId);
  const targetId = targetByName.get(colorName);

  if (!targetId) return { missing: colorName };

  return {
    color: {
      type: "VARIABLE_ALIAS",
      id: targetId
    }
  };
}

function processPaints(paints, sourceIds, targetByName) {
  if (!Array.isArray(paints) || paints === figma.mixed) {
    return { paints, count: 0, missing: [] };
  }

  let count = 0;
  const missing = new Set();

  const updated = paints.map(paint => {
    let changed = false;
    let result = { ...paint };

    if (paint.type === "SOLID") {
      const binding = replaceBinding(
        paint.boundVariables,
        sourceIds,
        targetByName
      );

      if (binding?.missing) {
        missing.add(binding.missing);
      } else if (binding) {
        result.boundVariables = {
          ...(paint.boundVariables || {}),
          ...binding
        };
        count++;
        changed = true;
      }
    }

    if (
      paint.type.startsWith("GRADIENT_") &&
      Array.isArray(paint.gradientStops)
    ) {
      result.gradientStops = paint.gradientStops.map(stop => {
        const binding = replaceBinding(
          stop.boundVariables,
          sourceIds,
          targetByName
        );

        if (binding?.missing) {
          missing.add(binding.missing);
          return stop;
        }

        if (!binding) return stop;

        count++;
        changed = true;

        return {
          ...stop,
          boundVariables: {
            ...(stop.boundVariables || {}),
            ...binding
          }
        };
      });
    }

    return changed ? result : paint;
  });

  return {
    paints: updated,
    count,
    missing: Array.from(missing)
  };
}

function processEffects(effects, sourceIds, targetByName) {
  if (!Array.isArray(effects) || effects === figma.mixed) {
    return { effects, count: 0, missing: [] };
  }

  let count = 0;
  const missing = new Set();

  const updated = effects.map(effect => {
    const binding = replaceBinding(
      effect.boundVariables,
      sourceIds,
      targetByName
    );

    if (binding?.missing) {
      missing.add(binding.missing);
      return effect;
    }

    if (!binding) return effect;

    count++;

    return {
      ...effect,
      boundVariables: {
        ...(effect.boundVariables || {}),
        ...binding
      }
    };
  });

  return {
    effects: updated,
    count,
    missing: Array.from(missing)
  };
}

function processText(node, sourceIds, targetByName) {
  if (node.type !== "TEXT") {
    return { count: 0, missing: [] };
  }

  let count = 0;
  const missing = new Set();

  try {
    const segments = node.getStyledTextSegments(["fills"]);

    for (const segment of segments) {
      const result = processPaints(
        segment.fills,
        sourceIds,
        targetByName
      );

      if (result.count > 0) {
        node.setRangeFills(
          segment.start,
          segment.end,
          result.paints
        );

        count += result.count;
      }

      result.missing.forEach(x => missing.add(x));
    }
  } catch (error) {
    console.warn("Text processing:", error);
  }

  return {
    count,
    missing: Array.from(missing)
  };
}

async function swap(msg) {
  const selection = figma.currentPage.selection;

  if (!selection.length) {
    figma.ui.postMessage({
      type: "result",
      error: "Сначала выдели Frame."
    });
    return;
  }

  const collection = collections.find(
    c => c.id === msg.collectionId
  );

  if (!collection) return;

  const collectionIds = new Set(collection.variableIds);

  const collectionVariables = variables.filter(
    v => collectionIds.has(v.id)
  );

  const sourceIds = new Map();
  const targetByName = new Map();

  for (const variable of collectionVariables) {
    const parsed = getGroup(variable.name);
    if (!parsed) continue;

    if (parsed.group === msg.fromGroup) {
      sourceIds.set(variable.id, parsed.colorName);
    }

    if (parsed.group === msg.toGroup) {
      targetByName.set(parsed.colorName, variable.id);
    }
  }

  // Проверяем наличие совпадающих цветов
  const matchingColors = [...sourceIds.values()].filter(
    colorName => targetByName.has(colorName)
  );

  if (matchingColors.length === 0) {
    figma.ui.postMessage({
      type: "result",
      error: "В выбранных папках нет совпадающих цветовых Variables. Замена и переименование отменены."
    });
    return;
  }

  const nodes = getAllNodes(selection);
  const selectedContainers = selection
    .filter(isRenameableContainer)
    .map(node => ({ node, descendantIds: getDescendantIds(node) }));

  let paintsCount = 0;
  let effectsCount = 0;
  let textCount = 0;
  let changedElements = 0;
  let errors = 0;
  const changedNodeIds = new Set();

  const missing = new Set();

  for (const node of nodes) {
    let nodeChanged = false;

    for (const property of ["fills", "strokes"]) {
      if (!(property in node)) continue;

      if (node.type === "TEXT" && property === "fills") {
        continue;
      }

      try {
        const paints = node[property];
        if (!Array.isArray(paints)) continue;

        const result = processPaints(
          paints,
          sourceIds,
          targetByName
        );

        if (result.count > 0) {
          node[property] = result.paints;
          paintsCount += result.count;
          nodeChanged = true;
        }

        result.missing.forEach(x => missing.add(x));
      } catch (error) {
        errors++;
        console.warn(property, node.id, error);
      }
    }

    if ("effects" in node) {
      try {
        const result = processEffects(
          node.effects,
          sourceIds,
          targetByName
        );

        if (result.count > 0) {
          node.effects = result.effects;
          effectsCount += result.count;
          nodeChanged = true;
        }

        result.missing.forEach(x => missing.add(x));
      } catch (error) {
        errors++;
        console.warn("Effects", node.id, error);
      }
    }

    if (node.type === "TEXT") {
      const result = processText(
        node,
        sourceIds,
        targetByName
      );

      if (result.count > 0) {
        textCount += result.count;
        nodeChanged = true;
      }

      result.missing.forEach(x => missing.add(x));
    }

    if (nodeChanged) {
      changedElements++;
      changedNodeIds.add(node.id);
    }
  }

  // Каждый выделенный Frame / Master Component / Instance
  // получает суффикс только если изменения произошли внутри него.
  const renamedNodes = [];
  for (const item of selectedContainers) {
    const hasChanges = [...changedNodeIds].some(id => item.descendantIds.has(id));
    if (!hasChanges) continue;

    const result = renameSelectedNode(item.node, msg.fromGroup, msg.toGroup);
    if (result.renamed) {
      renamedNodes.push({ type: item.node.type, name: result.name });
    }
  }

  figma.ui.postMessage({
    type: "result",
    paints: paintsCount,
    effects: effectsCount,
    text: textCount,
    elements: changedElements,
    errors,
    missing: Array.from(missing),
    renamedNodes
  });
}

figma.ui.onmessage = async msg => {
  try {
    if (msg.type === "load") {
      await loadData();
    }

    if (msg.type === "swap") {
      await swap(msg);
    }

    if (msg.type === "close") {
      figma.closePlugin();
    }
  } catch (error) {
    figma.ui.postMessage({
      type: "fatal",
      message: String(error)
    });
  }
};

loadData().catch(error => {
  figma.ui.postMessage({
    type: "fatal",
    message: String(error)
  });
});
