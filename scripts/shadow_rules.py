"""Index detached shadows from the same CSS that declares them."""

import re


CSS_TOKEN = re.compile(r'''/\*[\s\S]*?\*/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\\.|[(){\[\]};,]''')
MARKER = re.compile(r'var\(\s*(--aurora-cast-[\w-]+)\s*\)')
MARKER_REFERENCE = re.compile(r'var\(\s*(--aurora-cast-[\w-]+)')
PSEUDO = re.compile(r'(?<!\\)::?(before|after)$', re.I)
LOCAL_SHADOWS = {'var(--switch-shadow)', 'var(--shadow-mode-toggle-selected)'}
SHADOW_DECLARATIONS = {'box-shadow', '--composer-layout-surface-shadow', '--tw-shadow'}
MESSAGE_MARKER = '--aurora-cast-message'
CHATGPT_MESSAGE = re.compile(r'\[data-user-message-bubble\b|\.user-message-bubble-color\b|\[data-aurora-surface=["\']message["\']\]')
NON_CHATGPT = ':not([data-aurora-site="chatgpt"])'
INSET = re.compile(r'(?:^|\s)inset(?:\s|$)')


def rules_and_declarations(source):
    """Yield a rule's effective selector and declarations, including nested rules."""
    source = re.sub(r'/\*[\s\S]*?\*/', ' ', source)
    blocks = [('', False)]
    start = depth = 0
    for match in CSS_TOKEN.finditer(source):
        token = match[0]
        if token in ('[', '('):
            depth += 1
        elif token in (']', ')'):
            depth -= 1
        elif not depth and token in '{};':
            statement = source[start:match.start()].strip()
            start = match.end()
            selector, keyframes = blocks[-1]
            if token == '{':
                if statement.startswith('@'):
                    blocks.append((selector, keyframes or 'keyframes' in statement.split()[0]))
                elif keyframes or not selector:
                    blocks.append((statement, keyframes))
                else:
                    parent = f':is({selector})'
                    nested = ','.join(part.replace('&', parent) if '&' in part else f'{parent} {part}'
                                      for part in split_list(statement))
                    blocks.append((nested, keyframes))
            else:
                if selector and ':' in statement:
                    name, value = statement.split(':', 1)
                    yield selector, name.strip(), value.removesuffix('!important').strip(), keyframes
                if token == '}':
                    blocks.pop()


def split_list(value):
    start = depth = 0
    for match in CSS_TOKEN.finditer(value):
        token = match[0]
        if token in ('[', '('):
            depth += 1
        elif token in (']', ')'):
            depth -= 1
        elif not depth and token == ',':
            yield value[start:match.start()].strip()
            start = match.end()
    yield value[start:].strip()


HOST_SITE_ID = {
    'chatgpt.com': 'chatgpt',
    'claude.ai': 'claude',
    'gemini.google.com': 'gemini',
    'grok.com': 'grok',
    'chat.qwen.ai': 'qwen',
    'coder.qwen.ai': 'qwen',
    'aistudio.google.com': 'aistudio',
    'chat.deepseek.com': 'deepseek',
    'huggingface.co': 'huggingface',
}
SITE_ATTR = re.compile(r'\[data-aurora-site=["\']([^"\']+)["\']\]')
NOT_SITE_ATTR = re.compile(r':not\(\[data-aurora-site=["\']([^"\']+)["\']\]\)')


def _matches_site(selector, site_id):
    if not site_id:
        return True
    for excluded in NOT_SITE_ATTR.findall(selector):
        if excluded == site_id:
            return False
    without_not = NOT_SITE_ATTR.sub('', selector)
    required = set(SITE_ATTR.findall(without_not))
    return not required or site_id in required


NATIVE_CONTROL_GUARD = re.compile(
    r':not\(:where\(\[role="switch"\][^)]*(?:\([^)]*\)[^)]*)*\)\)(?::not\(:where\(\[role="switch"\][^)]*(?:\([^)]*\)[^)]*)*\)\s*\*\))?'
)
ROOT_SITE_PREFIX = re.compile(
    r'html(?::root)?\.cgpt-ambient-on(?:\[data-aurora-site="[^"]+"\])?(?=\s)'
)


def _simplify_candidate(sel):
    sel = NATIVE_CONTROL_GUARD.sub('', re.sub(r'\s+', ' ', sel).strip())
    sel = ROOT_SITE_PREFIX.sub('', sel).strip()
    return sel


def filter_for_host(selectors, host):
    """Prune selectors that target a different Aurora site and compact whitespace."""
    site_id = HOST_SITE_ID.get(host)
    kept = []
    for raw in selectors:
        compact = NATIVE_CONTROL_GUARD.sub('', re.sub(r'\s+', ' ', raw).strip())
        # Unwrap top-level :is(...) lists so mixed-site rules drop foreign branches.
        if compact.startswith(':is(') and compact.endswith(')'):
            depth = 0
            wraps_whole = True
            for i, ch in enumerate(compact):
                if ch in '([':
                    depth += 1
                elif ch in ')]':
                    depth -= 1
                    if depth == 0 and i < len(compact) - 1:
                        wraps_whole = False
                        break
            if wraps_whole:
                inner = [_simplify_candidate(p) for p in split_list(compact[4:-1]) if p and _matches_site(p, site_id)]
                if not inner:
                    continue
                compact = inner[0] if len(inner) == 1 else f":is({','.join(inner)})"
                kept.append(compact)
                continue
        if _matches_site(compact, site_id):
            kept.append(_simplify_candidate(compact))
    return sorted(set(kept))


def shadow_rules(path, css, markers, *, chatgpt=False):
    indexed = {'element': set(), 'before': set(), 'after': set()}
    for selector, name, value, keyframes in rules_and_declarations(css):
        references = set(MARKER_REFERENCE.findall(value))
        if references and (references - markers or references != set(MARKER.findall(value))):
            raise ValueError(f'{path}: use defined cast markers without a local fallback ({selector})')
        if name == MESSAGE_MARKER and (selector != ':root' or value != '0 0 0 -108px transparent'):
            raise ValueError(f'{path}: the ChatGPT message cast marker must stay transparent ({selector})')
        message = chatgpt and any(CHATGPT_MESSAGE.search(part) and NON_CHATGPT not in part
                                  for part in split_list(selector))
        if message and name.startswith('--aurora-cast-'):
            raise ValueError(f'{path}: ChatGPT message bubbles cannot override cast markers ({selector})')
        if message and name == 'filter' and re.search(r'\bdrop-shadow\s*\(', value, re.I):
            raise ValueError(f'{path}: ChatGPT message bubbles cannot paint a local drop shadow ({selector})')
        if name in SHADOW_DECLARATIONS:
            for layer in split_list(value):
                if message and layer not in {'none', f'var({MESSAGE_MARKER})'} and not INSET.search(layer):
                    raise ValueError(f'{path}: ChatGPT message bubbles must cast outer shadows in the transcript ({selector})')
                if layer in {'none', *LOCAL_SHADOWS} or MARKER.fullmatch(layer):
                    continue
                if re.search(r'\binset\b', layer) or re.fullmatch(r'var\(--tw-ring[\w-]*,\s*0 0 #0000\)', layer):
                    continue
                # The original outline is part of the focused control's affordance.
                if selector.endswith(':focus') and layer == '0 0 0 2px rgba(255, 255, 255, 0.1)':
                    continue
                # Stars are wallpaper artwork and live behind all website surfaces.
                if path == 'theme-background.css' and selector.endswith(' .space-twinkle'):
                    continue
                raise ValueError(f'{path}: cast shadows must use the detached renderer ({selector}, {layer})')
        if name.startswith('--aurora-cast-') and path != 'glass-shadows.css':
            raise ValueError(f'{path}: cast markers belong to glass-shadows.css ({name})')
        if not references and name != '--aurora-shadow-probe':
            continue
        if keyframes:
            raise ValueError(f'{path}: animate the shadow value, not its paint marker ({selector})')
        for part in split_list(selector):
            pseudo = PSEUDO.search(part)
            if pseudo:
                indexed[pseudo[1].lower()].add(part[:pseudo.start()])
            else:
                indexed['element'].add(part)
    return {part: sorted(selectors) for part, selectors in indexed.items()}
