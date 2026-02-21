document.addEventListener('DOMContentLoaded', function () {
  var canvas = document.getElementById('world');
  var timelineCanvas = document.getElementById('timeline');
  var statsPanel = document.getElementById('stats');
  var inspectPanel = document.getElementById('inspect');

  // Full-screen canvases
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  timelineCanvas.width = window.innerWidth;
  timelineCanvas.height = window.innerHeight;

  var sim = new Simulation(canvas, timelineCanvas, updateStats);
  sim.init();
  sim.start();

  // --- Stats display ---
  function updateStats(stats) {
    statsPanel.innerHTML =
      '<div class="stat-group">' +
        '<div class="stat-label">TICK</div>' +
        '<div class="stat-value">' + stats.tick.toLocaleString() + '</div>' +
      '</div>' +
      '<div class="stat-group">' +
        '<div class="stat-label">FPS</div>' +
        '<div class="stat-value">' + stats.fps + '</div>' +
      '</div>' +
      '<div class="stat-group">' +
        '<div class="stat-label">POPULATION</div>' +
        '<div class="stat-value">' + stats.population + '</div>' +
      '</div>' +
      '<div class="stat-group">' +
        '<div class="stat-label">FOOD</div>' +
        '<div class="stat-value">' + stats.food + '</div>' +
      '</div>' +
      '<div class="stat-divider"></div>' +
      '<div class="stat-group">' +
        '<div class="stat-label">HERBIVORES</div>' +
        '<div class="stat-value green">' + stats.herbivores + '</div>' +
      '</div>' +
      '<div class="stat-group">' +
        '<div class="stat-label">OMNIVORES</div>' +
        '<div class="stat-value yellow">' + stats.omnivores + '</div>' +
      '</div>' +
      '<div class="stat-group">' +
        '<div class="stat-label">CARNIVORES</div>' +
        '<div class="stat-value red">' + stats.carnivores + '</div>' +
      '</div>' +
      '<div class="stat-divider"></div>' +
      '<div class="stat-group">' +
        '<div class="stat-label">AVG ENERGY</div>' +
        '<div class="stat-value">' + stats.avgEnergy + '</div>' +
      '</div>' +
      '<div class="stat-group">' +
        '<div class="stat-label">AVG SIZE</div>' +
        '<div class="stat-value">' + stats.avgSize + '</div>' +
      '</div>' +
      '<div class="stat-group">' +
        '<div class="stat-label">AVG SPEED</div>' +
        '<div class="stat-value">' + stats.avgSpeed + '</div>' +
      '</div>' +
      '<div class="stat-group">' +
        '<div class="stat-label">AVG DIET</div>' +
        '<div class="stat-value">' + stats.avgDiet + '</div>' +
      '</div>' +
      '<div class="stat-divider"></div>' +
      '<div class="stat-group">' +
        '<div class="stat-label">MAX GEN</div>' +
        '<div class="stat-value">' + stats.maxGeneration + '</div>' +
      '</div>' +
      '<div class="stat-group">' +
        '<div class="stat-label">AVG GEN</div>' +
        '<div class="stat-value">' + stats.avgGeneration + '</div>' +
      '</div>' +
      '<div class="stat-group">' +
        '<div class="stat-label">TOTAL BORN</div>' +
        '<div class="stat-value">' + stats.totalBorn.toLocaleString() + '</div>' +
      '</div>' +
      '<div class="stat-group">' +
        '<div class="stat-label">TOTAL DIED</div>' +
        '<div class="stat-value">' + stats.totalDied.toLocaleString() + '</div>' +
      '</div>';

    // Species section
    if (stats.species && stats.species.count > 0) {
      statsPanel.innerHTML +=
        '<div class="stat-divider"></div>' +
        '<div class="stat-group">' +
          '<div class="stat-label">SPECIES</div>' +
          '<div class="stat-value">' + stats.species.count + '</div>' +
        '</div>' +
        '<div class="stat-group">' +
          '<div class="stat-label">EXTINCT</div>' +
          '<div class="stat-value" style="color:rgba(255,255,255,0.3)">' + stats.species.extinct + '</div>' +
        '</div>';

      // Top species
      var top = stats.species.top;
      for (var i = 0; i < top.length; i++) {
        statsPanel.innerHTML +=
          '<div class="stat-group">' +
            '<div class="stat-label" style="color:' + top[i].color + '">' + top[i].name.toUpperCase() + '</div>' +
            '<div class="stat-value">' + top[i].population + '</div>' +
          '</div>';
      }
    }

    // Analytics metrics in stats panel
    if (stats.analytics) {
      var fsColor = stats.analytics.foodSeek > 0.5 ? '#50dc64'
        : stats.analytics.foodSeek < -0.5 ? '#ff6b6b' : 'rgba(255,255,255,0.85)';
      statsPanel.innerHTML +=
        '<div class="stat-divider"></div>' +
        '<div class="stat-group">' +
          '<div class="stat-label">FOOD SEEKING</div>' +
          '<div class="stat-value" style="color:' + fsColor + '">' +
            (stats.analytics.foodSeek >= 0 ? '+' : '') + stats.analytics.foodSeek.toFixed(2) +
          '</div>' +
        '</div>' +
        '<div class="stat-group">' +
          '<div class="stat-label">AVG LIFESPAN</div>' +
          '<div class="stat-value">' + Math.round(stats.analytics.lifespan) + '</div>' +
        '</div>';
    }

    // Update inspect panel if creature selected
    updateInspectPanel();
  }

  // --- Inspect panel ---
  var geneNames = ['SIZ', 'SPD', 'SNS', 'DIT', 'AGG', 'EFF', 'RPR', 'MUT', 'HUE', 'SAT', 'TRN', 'SOC'];
  var geneColors = [
    '#6ea8fe', '#ffd666', '#69db7c', '#ff6b6b', '#ff922b',
    '#66d9e8', '#da77f2', '#e599f7', '#a9e34b', '#ffa8a8',
    '#74c0fc', '#63e6be'
  ];

  function updateInspectPanel() {
    var creature = sim.selectedCreature;
    if (!creature || !creature.alive) {
      inspectPanel.className = '';
      return;
    }

    inspectPanel.className = 'active';

    var dietLabel = creature.diet < 0.3 ? 'HERBIVORE'
      : creature.diet > 0.7 ? 'CARNIVORE' : 'OMNIVORE';
    var dietColor = creature.diet < 0.3 ? '#50dc64'
      : creature.diet > 0.7 ? '#dc5050' : '#dcdc50';

    var sp = sim.speciesTracker.getSpeciesForCreature(creature.id);
    var speciesLabel = sp ? sp.name : 'Unclassified';
    var speciesColor = sp ? sp.color : 'rgba(255,255,255,0.4)';

    var html =
      '<div class="inspect-header">' +
        '<span class="creature-id" style="color: hsl(' + creature.hue + ',' + creature.saturation + '%,65%)">' +
          'CREATURE #' + creature.id +
        '</span>' +
        '<span class="creature-gen">GEN ' + creature.generation + '</span>' +
      '</div>' +
      '<div class="inspect-trait">' +
        '<span class="inspect-trait-label">SPECIES</span>' +
        '<span class="inspect-trait-value" style="color:' + speciesColor + '">' + speciesLabel + '</span>' +
      '</div>' +
      '<div class="inspect-trait">' +
        '<span class="inspect-trait-label">TYPE</span>' +
        '<span class="inspect-trait-value" style="color:' + dietColor + '">' + dietLabel + '</span>' +
      '</div>' +
      '<div class="inspect-trait">' +
        '<span class="inspect-trait-label">AGE</span>' +
        '<span class="inspect-trait-value">' + creature.age + '</span>' +
      '</div>' +
      '<div class="inspect-trait">' +
        '<span class="inspect-trait-label">ENERGY</span>' +
        '<span class="inspect-trait-value">' + Math.round(creature.energy) + ' / ' + Math.round(creature.maxEnergy) + '</span>' +
      '</div>' +
      '<div class="inspect-trait">' +
        '<span class="inspect-trait-label">SIZE</span>' +
        '<span class="inspect-trait-value">' + creature.size.toFixed(1) + '</span>' +
      '</div>' +
      '<div class="inspect-trait">' +
        '<span class="inspect-trait-label">SPEED</span>' +
        '<span class="inspect-trait-value">' + creature.maxSpeed.toFixed(1) + '</span>' +
      '</div>' +
      '<div class="inspect-trait">' +
        '<span class="inspect-trait-label">SENSE</span>' +
        '<span class="inspect-trait-value">' + Math.round(creature.senseRadius) + 'px</span>' +
      '</div>' +
      '<div class="inspect-divider"></div>' +
      '<div style="color:rgba(255,255,255,0.3);font-size:9px;letter-spacing:1px;margin-bottom:6px">GENOME</div>';

    // Trait gene bars
    for (var i = 0; i < TRAIT_COUNT; i++) {
      var val = creature.genome.get(i);
      var pct = (val * 100).toFixed(0);
      html +=
        '<div class="gene-bar-row">' +
          '<span class="gene-bar-label">' + geneNames[i] + '</span>' +
          '<div class="gene-bar-track">' +
            '<div class="gene-bar-fill" style="width:' + pct + '%;background:' + geneColors[i] + '"></div>' +
          '</div>' +
        '</div>';
    }

    // Brain activity
    var inputNames = ['NRG', 'F.D', 'F.A', 'C1D', 'C1A', 'C1S', 'C2D', 'C2A', 'C2S', 'CRW', 'WAL', 'BIA'];
    html += '<div class="inspect-divider"></div>' +
      '<div style="color:rgba(255,255,255,0.3);font-size:9px;letter-spacing:1px;margin-bottom:6px">BRAIN</div>';

    // Inputs
    for (var i = 0; i < creature.lastInputs.length; i++) {
      var v = creature.lastInputs[i];
      var pctVal = ((v + 1) / 2 * 100); // map -1..1 to 0..100
      if (i === 0 || i === 11) pctVal = v * 100; // energy and bias are 0..1
      pctVal = Math.max(0, Math.min(100, pctVal));
      var barColor = v >= 0 ? '#4dabf7' : '#ff6b6b';
      html +=
        '<div class="gene-bar-row">' +
          '<span class="gene-bar-label">' + inputNames[i] + '</span>' +
          '<div class="gene-bar-track">' +
            '<div class="gene-bar-fill" style="width:' + pctVal.toFixed(0) + '%;background:' + barColor + '"></div>' +
          '</div>' +
        '</div>';
    }

    // Outputs
    html += '<div class="inspect-divider"></div>';
    var turnVal = creature.lastOutputs[0];
    var speedVal = creature.lastOutputs[1];
    html +=
      '<div class="inspect-trait">' +
        '<span class="inspect-trait-label">TURN</span>' +
        '<span class="inspect-trait-value" style="color:' + (turnVal > 0 ? '#4dabf7' : '#ff6b6b') + '">' +
          (turnVal > 0 ? 'R ' : 'L ') + Math.abs(turnVal).toFixed(2) +
        '</span>' +
      '</div>' +
      '<div class="inspect-trait">' +
        '<span class="inspect-trait-label">THROTTLE</span>' +
        '<span class="inspect-trait-value">' + ((speedVal + 1) / 2 * 100).toFixed(0) + '%</span>' +
      '</div>';

    // Neural Signature — brain pathway analysis
    html += '<div class="inspect-divider"></div>' +
      '<div style="color:rgba(255,255,255,0.3);font-size:9px;letter-spacing:1px;margin-bottom:6px">NEURAL SIGNATURE</div>';

    var foodSeek = Analytics.foodSeekingScore(creature.brain);
    var energyMgt = Analytics.energyManagementScore(creature.brain);
    var wallReact = Analytics.wallReactionScore(creature.brain);
    var creatureReact = Analytics.creatureReactionScore(creature.brain);

    var fsColor = foodSeek > 1 ? '#50dc64' : foodSeek < -1 ? '#ff6b6b' : 'rgba(255,255,255,0.5)';
    var fsLabel = foodSeek > 1 ? 'SEEKER' : foodSeek < -1 ? 'AVOIDER' : 'NEUTRAL';
    html +=
      '<div class="inspect-trait">' +
        '<span class="inspect-trait-label">FOOD\u2192TURN</span>' +
        '<span class="inspect-trait-value" style="color:' + fsColor + '">' +
          (foodSeek >= 0 ? '+' : '') + foodSeek.toFixed(1) + ' ' + fsLabel +
        '</span>' +
      '</div>';

    var emColor = energyMgt > 0.5 ? '#50dc64' : 'rgba(255,255,255,0.5)';
    html +=
      '<div class="inspect-trait">' +
        '<span class="inspect-trait-label">NRG\u2192SPD</span>' +
        '<span class="inspect-trait-value" style="color:' + emColor + '">' +
          (energyMgt >= 0 ? '+' : '') + energyMgt.toFixed(1) +
        '</span>' +
      '</div>' +
      '<div class="inspect-trait">' +
        '<span class="inspect-trait-label">WALL\u2192TURN</span>' +
        '<span class="inspect-trait-value" style="color:#ffd666">' + wallReact.toFixed(1) + '</span>' +
      '</div>' +
      '<div class="inspect-trait">' +
        '<span class="inspect-trait-label">PEER\u2192TURN</span>' +
        '<span class="inspect-trait-value" style="color:#da77f2">' + creatureReact.toFixed(1) + '</span>' +
      '</div>';

    // Lifetime stats
    html += '<div class="inspect-divider"></div>' +
      '<div class="inspect-trait">' +
        '<span class="inspect-trait-label">FOOD EATEN</span>' +
        '<span class="inspect-trait-value">' + creature.foodEaten + '</span>' +
      '</div>' +
      '<div class="inspect-trait">' +
        '<span class="inspect-trait-label">PREY KILLED</span>' +
        '<span class="inspect-trait-value">' + creature.preyKilled + '</span>' +
      '</div>';

    inspectPanel.innerHTML = html;
  }

  // --- Click handling ---
  canvas.addEventListener('click', function (e) {
    var rect = canvas.getBoundingClientRect();
    var x = e.clientX - rect.left;
    var y = e.clientY - rect.top;

    var result = sim.handleClick(x, y);

    // If god mode returned a string, it was a tool action
    if (typeof result === 'string') {
      return;
    }

    // Otherwise it was a creature select (or null)
    if (!result) {
      inspectPanel.className = '';
    }
    updateInspectPanel();
  });

  // Touch handling
  canvas.addEventListener('touchstart', function (e) {
    e.preventDefault();
    var touch = e.touches[0];
    var rect = canvas.getBoundingClientRect();
    var x = touch.clientX - rect.left;
    var y = touch.clientY - rect.top;
    var result = sim.handleClick(x, y);
    if (typeof result === 'string') return;
    if (!result) inspectPanel.className = '';
    updateInspectPanel();
  }, { passive: false });

  canvas.addEventListener('touchmove', function (e) {
    e.preventDefault();
  }, { passive: false });

  // --- Cursor update ---
  canvas.addEventListener('mousemove', function () {
    if (sim.god.active && sim.god.currentTool.cursor) {
      canvas.style.cursor = sim.god.currentTool.cursor;
    } else {
      canvas.style.cursor = 'default';
    }
  });

  // --- Keyboard controls ---
  document.addEventListener('keydown', function (e) {
    switch (e.key) {
      case ' ':
        e.preventDefault();
        sim.toggle();
        break;
      case 'e':
        sim.renderer.showEnergy = !sim.renderer.showEnergy;
        break;
      case 's':
        sim.renderer.showSenseRadius = !sim.renderer.showSenseRadius;
        break;
      case 'a':
        sim.analytics.visible = !sim.analytics.visible;
        break;
      case 'r':
        sim.renderer.showTrails = !sim.renderer.showTrails;
        break;
      case 'f':
        sim.renderer.showFitness = !sim.renderer.showFitness;
        break;
      case '[':
        sim.saveWorld();
        break;
      case ']':
        sim.loadWorld();
        break;
      case 't':
        sim.timeline.visible = !sim.timeline.visible;
        if (!sim.timeline.visible) {
          var tlCtx = timelineCanvas.getContext('2d');
          tlCtx.clearRect(0, 0, timelineCanvas.width, timelineCanvas.height);
        }
        break;
      case 'g':
        sim.god.toggle();
        if (!sim.god.active) {
          canvas.style.cursor = 'default';
        }
        break;
      case 'Tab':
        if (sim.god.active) {
          e.preventDefault();
          sim.god.cycleTool(1);
        }
        break;
      case 'Escape':
        if (sim.god.active) {
          sim.god.toggle();
          canvas.style.cursor = 'default';
        } else {
          sim.selectedCreature = null;
          sim.renderer.selectedCreature = null;
          inspectPanel.className = '';
        }
        break;
      case '1':
        if (sim.god.active) { sim.god.setTool('NONE'); }
        else { sim.speed = 1; }
        break;
      case '2':
        if (sim.god.active) { sim.god.setTool('FOOD'); }
        else { sim.speed = 2; }
        break;
      case '3':
        if (sim.god.active) { sim.god.setTool('SPAWN'); }
        else { sim.speed = 5; }
        break;
      case '4':
        if (sim.god.active) { sim.god.setTool('SMITE'); }
        else { sim.speed = 10; }
        break;
      case '5':
        if (sim.god.active) { sim.god.setTool('NUKE'); }
        else { sim.speed = 25; }
        break;
      case '6':
        if (!sim.god.active) { sim.speed = 50; }
        break;
    }
  });

  // Mobile controls
  document.querySelectorAll('.mobile-btn').forEach(function(btn) {
    btn.addEventListener('click', function(e) {
      e.stopPropagation();
      var action = btn.dataset.action;
      switch(action) {
        case 'pause': sim.toggle(); break;
        case 'speed':
          var speeds = [1, 2, 5, 10, 25, 50];
          var labels = ['1x', '2x', '5x', '10x', '25x', '50x'];
          var idx = speeds.indexOf(sim.speed);
          idx = (idx + 1) % speeds.length;
          sim.speed = speeds[idx];
          btn.textContent = labels[idx];
          break;
        case 'energy': sim.renderer.showEnergy = !sim.renderer.showEnergy; break;
        case 'godmode':
          sim.god.toggle();
          if (!sim.god.active) canvas.style.cursor = 'default';
          break;
      }
    });
  });

  // --- Resize ---
  window.addEventListener('resize', function () {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    timelineCanvas.width = window.innerWidth;
    timelineCanvas.height = window.innerHeight;
    sim.world.width = canvas.width;
    sim.world.height = canvas.height;
  });
});
