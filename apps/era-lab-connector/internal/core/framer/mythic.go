package framer

import (
	"bytes"
	"strings"
)

type mythicStream struct {
	buf      []byte
	maxBytes int
}

func NewMythic(maxBytes int) Stream {
	if maxBytes <= 0 {
		maxBytes = 262144
	}
	return &mythicStream{maxBytes: maxBytes}
}

func (m *mythicStream) Name() string { return "mythic-c2" }

func (m *mythicStream) Feed(chunk []byte) []Frame {
	m.buf = append(m.buf, chunk...)
	var out []Frame
	for {
		if len(m.buf) > m.maxBytes {
			wire := append([]byte(nil), m.buf...)
			out = append(out, Frame{Payload: wire, Wire: wire, Complete: false, End: "max_size"})
			m.buf = nil
			return out
		}
		ready := takeReadyLine(m.buf)
		if ready != nil {
			m.buf = m.buf[len(ready.Wire):]
			out = append(out, *ready)
			continue
		}
		endIdx := indexEndResultCR(m.buf)
		if endIdx < 0 {
			return out
		}
		wire := append([]byte(nil), m.buf[:endIdx]...)
		m.buf = m.buf[endIdx:]
		out = append(out, Frame{Payload: wire, Wire: wire, Complete: true, End: "end_result"})
	}
}

func (m *mythicStream) Flush(reason string) []Frame {
	if len(m.buf) == 0 {
		return nil
	}
	wire := append([]byte(nil), m.buf...)
	m.buf = nil
	complete := false
	end := reason
	if hasEndResult(wire) {
		complete = true
		end = "end_result"
	}
	return []Frame{{Payload: wire, Wire: wire, Complete: complete, End: end}}
}

func takeReadyLine(buf []byte) *Frame {
	if !bytes.HasPrefix(buf, []byte("MYTHIC ")) {
		return nil
	}
	cr := bytes.IndexByte(buf, CR)
	if cr < 0 {
		return nil
	}
	line := buf[:cr+1]
	if !strings.Contains(string(line), "RESULT_READY") {
		return nil
	}
	// single-line handshake only when RESULT_READY appears before any DATE/SID block
	if bytes.Contains(line, []byte("RESULT;")) && !bytes.Contains(line, []byte("RESULT_READY")) {
		return nil
	}
	wire := append([]byte(nil), line...)
	return &Frame{Payload: wire, Wire: wire, Complete: true, End: "ready"}
}

func indexEndResultCR(buf []byte) int {
	// END_RESULT or END_CALI followed by CR (or EOF handled in Flush)
	for _, key := range []string{"END_RESULT", "END_CALI"} {
		idx := bytes.Index(buf, []byte(key))
		if idx < 0 {
			continue
		}
		rest := buf[idx:]
		cr := bytes.IndexByte(rest, CR)
		if cr >= 0 {
			return idx + cr + 1
		}
	}
	return -1
}

func hasEndResult(buf []byte) bool {
	return bytes.Contains(buf, []byte("END_RESULT")) || bytes.Contains(buf, []byte("END_CALI"))
}
