"""Seleção de encoder de hardware por plataforma (lógica pura, testável)."""

VAAPI_DEVICE = "/dev/dri/renderD128"


def hardware_candidates(codec, platform_name, vaapi_available):
    """Return (vendor, encoder, strategy) candidates in preference order.

    AMF needs AMD's proprietary runtime, present on Windows but absent
    on open-driver Linux (Mesa), where VAAPI is the AMD/Intel path.
    NVENC and QSV work on both platforms.
    """
    suffix = 'h264' if codec == 'h264' else 'hevc'
    candidates = [('nvidia', f'{suffix}_nvenc', 'nvenc')]
    if platform_name == 'nt':
        candidates.append(('amd', f'{suffix}_amf', 'amf'))
        candidates.append(('intel', f'{suffix}_qsv', 'qsv'))
    else:
        if vaapi_available:
            candidates.append(('amd', f'{suffix}_vaapi', 'vaapi'))
            candidates.append(('intel', f'{suffix}_vaapi', 'vaapi'))
        candidates.append(('intel', f'{suffix}_qsv', 'qsv'))
    return candidates
