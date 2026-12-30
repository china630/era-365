package print

import (
	"bytes"
	"testing"
)

func TestRenderRelayPayloadKitchenStructured(t *testing.T) {
	payload := map[string]any{
		"printerId": "k1",
		"kitchenRenderV1": map[string]any{
			"tableCode": "01",
			"waiter":    "Ali",
			"guests":    2,
			"station":   "MAIN",
			"course":    1,
			"widthMm":   80,
			"codePage":  "CP857",
			"locale":    "az",
			"lines": []any{
				map[string]any{
					"qty":         1,
					"description": "Şorba ə Салат",
					"modifiers":   []any{map[string]any{"name": "Böyük"}},
				},
			},
		},
	}
	docs, ok := RenderRelayPayload(payload, 80, "CP857")
	if !ok || len(docs) != 1 {
		t.Fatalf("structured render failed: ok=%v n=%d", ok, len(docs))
	}
	if bytes.Contains(docs[0], []byte("əğıöüşç")) {
		t.Fatal("probe line must not print")
	}
	if bytes.Contains(docs[0], []byte("?")) {
		t.Fatal("CP857 kitchen render must not replace ə/Cyrillic with '?'")
	}
	utf, utfOK := RenderRelayPayload(map[string]any{
		"kitchenRenderV1": map[string]any{
			"tableCode": "01", "waiter": "Ali", "guests": 1, "station": "MAIN",
			"widthMm": 80, "codePage": "UTF-8",
			"lines": []any{map[string]any{"qty": 1, "description": "Şorba ə Салат"}},
		},
	}, 80, "UTF-8")
	if !utfOK || len(utf) != 1 || !bytes.Contains(utf[0], []byte("Şorba ə")) || !bytes.Contains(utf[0], []byte("Салат")) {
		t.Fatalf("utf-8 kitchen text missing: %q", utf)
	}
}

func TestRenderRelayPayloadFallsBackWithoutStructured(t *testing.T) {
	_, ok := RenderRelayPayload(map[string]any{"payloadB64": "QQ==", "printerId": "k1"}, 80, "CP857")
	if ok {
		t.Fatal("legacy payload must not claim structured render")
	}
}
