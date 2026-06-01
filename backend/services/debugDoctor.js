const fs = require('fs');
const { getChromeExecutablePath } = require('./browser');
const { getContainerInfo, stopContainer, startContainer, ensureImage, execInContainer } = require('./container');

const matchKnownIssue = (message = '') => {
  const text = String(message).toLowerCase();
  if (text.includes('could not find chrome') || text.includes('browser start failed') || text.includes('puppeteer')) {
    return {
      code: 'browser-chrome',
      title: 'Browser runtime problem',
      summary: 'Chromium or Puppeteer failed to start.',
      fix: 'refresh-browser-runtime',
      fixLabel: 'Repair Browser Runtime',
    };
  }
  if (text.includes('docker') || text.includes('container') || text.includes('workspace')) {
    return {
      code: 'container-runtime',
      title: 'Linux workspace problem',
      summary: 'The personal Linux container may need a restart or image check.',
      fix: 'restart-container',
      fixLabel: 'Restart Workspace',
    };
  }
  if (text.includes('apt') || text.includes('flatpak') || text.includes('package')) {
    return {
      code: 'package-manager',
      title: 'Package manager problem',
      summary: 'APT or Flatpak metadata may need refreshing.',
      fix: 'repair-package-cache',
      fixLabel: 'Repair Package Cache',
    };
  }
  if (text.includes('vpn') || text.includes('proxy') || text.includes('network')) {
    return {
      code: 'network-route',
      title: 'Network route problem',
      summary: 'The browser route or VPN/proxy setting may be stale.',
      fix: 'clear-browser-route',
      fixLabel: 'Clear Browser Route',
    };
  }
  return {
    code: 'unknown',
    title: 'Unexpected app problem',
    summary: 'OxideOS caught this error and can run a general health check.',
    fix: 'doctor-check',
    fixLabel: 'Run Health Check',
  };
};

const getDoctorReport = async (userId) => {
  const chromePath = getChromeExecutablePath?.();
  const container = await getContainerInfo(userId).catch(() => ({ status: 'unknown' }));
  const checks = [
    {
      id: 'chromium',
      label: 'Chromium executable',
      ok: !!chromePath && fs.existsSync(chromePath),
      detail: chromePath || 'No executable found',
      fix: 'refresh-browser-runtime',
    },
    {
      id: 'workspace',
      label: 'Linux workspace',
      ok: ['running', 'stopped'].includes(container.status),
      detail: container.status || 'unknown',
      fix: 'restart-container',
    },
    {
      id: 'packages',
      label: 'Package tools',
      ok: true,
      detail: 'APT/Flatpak repairs are available from Package Center',
      fix: 'repair-package-cache',
    },
  ];
  return { checks, suggestions: checks.filter(c => !c.ok) };
};

const applyFix = async (userId, fix) => {
  switch (fix) {
    case 'refresh-browser-runtime':
      return {
        ok: !!getChromeExecutablePath?.(),
        message: getChromeExecutablePath?.()
          ? `Chromium found at ${getChromeExecutablePath()}`
          : 'Chromium was not found. Rebuild the web image so Dockerfile installs chromium.',
      };
    case 'restart-container': {
      await stopContainer(userId);
      const info = await startContainer(userId);
      return { ok: true, message: 'Workspace restarted', info };
    }
    case 'repair-package-cache':
      await startContainer(userId);
      await execInContainer(userId, 'apt-get clean && rm -rf /var/lib/apt/lists/* && apt-get update');
      await execInContainer(userId, 'runuser -u cloudos -- env HOME=/home/cloudos flatpak repair --user || true');
      return { ok: true, message: 'Package cache refreshed' };
    case 'clear-browser-route':
      return { ok: true, message: 'Browser route can be cleared in this client', clientAction: 'clear-browser-route' };
    case 'doctor-check':
    default:
      return { ok: true, message: 'Health check complete', report: await getDoctorReport(userId) };
  }
};

module.exports = { matchKnownIssue, getDoctorReport, applyFix };
