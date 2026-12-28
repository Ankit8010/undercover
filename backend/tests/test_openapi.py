from typing import Any

from backend.main import app

HTTP_METHODS = {"get", "post", "put", "patch", "delete"}


def resolve(schema: dict[str, Any], components: dict[str, Any]) -> dict[str, Any]:
    ref = schema.get("$ref")
    if isinstance(ref, str):
        name = ref.rsplit("/", 1)[-1]
        return components["schemas"][name]
    return schema


def test_every_operation_follows_the_api_rules():
    spec = app.openapi()
    components = spec.get("components", {})
    operations = [
        (path, method, operation)
        for path, item in spec["paths"].items()
        for method, operation in item.items()
        if method in HTTP_METHODS
    ]
    assert operations
    for path, method, operation in operations:
        label = f"{method.upper()} {path}"
        assert operation.get("operationId"), label
        description = operation.get("description", "")
        assert description.strip(), label
        assert "\n" not in description.strip(), label
        for parameter in operation.get("parameters", []):
            assert parameter.get("required") is True, label
        body = operation.get("requestBody")
        if body is not None:
            assert body.get("required") is True, label
            schema = resolve(body["content"]["application/json"]["schema"], components)
            properties = schema.get("properties", {})
            assert set(schema.get("required", [])) == set(properties), label
