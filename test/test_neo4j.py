import sys
from neo4j import GraphDatabase

URI = "neo4j+ssc://2c6da3fa.databases.neo4j.io"
AUTH = ("neo4j", "rgwYkcpmdap7y_n1RrnjjqH5BYJkd1CSB4MzsDIQRD4")

driver = GraphDatabase.driver(URI, auth=AUTH)

def run():
    try:
        driver.verify_connectivity()
        print("连接成功")
    except Exception as e:
        print(f"连接失败: {e}")
        return 1

    with driver.session() as session:
        # 1. 创建测试节点
        try:
            result = session.run(
                "CREATE (p:Person {name: $name}) RETURN p",
                name="张三"
            )
            print("创建 Person 节点: 成功")
        except Exception as e:
            print(f"创建 Person 节点失败: {e}")

        try:
            result = session.run(
                "CREATE (c:Company {name: $name}) RETURN c",
                name="测试公司"
            )
            print("创建 Company 节点: 成功")
        except Exception as e:
            print(f"创建 Company 节点失败: {e}")

        # 2. 创建关系
        try:
            result = session.run("""
                MATCH (p:Person {name: '张三'}), (c:Company {name: '测试公司'})
                CREATE (p)-[:WORKS_FOR]->(c)
                RETURN p, c
            """)
            print("创建关系 WORKS_FOR: 成功")
        except Exception as e:
            print(f"创建关系失败: {e}")

        # 3. 查询所有 Person 节点
        try:
            result = session.run("MATCH (p:Person) RETURN p.name AS name")
            persons = [r["name"] for r in result]
            print(f"查询所有 Person 节点: {persons}")
        except Exception as e:
            print(f"查询失败: {e}")

        # 4. 查询张三及关联公司
        try:
            result = session.run("""
                MATCH (p:Person {name: '张三'})-[r]->(c)
                RETURN p.name AS person, type(r) AS relation, c.name AS company
            """)
            for record in result:
                print(f"查询张三及关联: {record['person']} -[:{record['relation']}]-> {record['company']}")
        except Exception as e:
            print(f"查询失败: {e}")

        # 5. 清理测试数据
        try:
            session.run("MATCH (p:Person {name: '张三'}) DETACH DELETE p")
            session.run("MATCH (c:Company {name: '测试公司'}) DETACH DELETE c")
            print("清理测试数据: 成功")
        except Exception as e:
            print(f"清理失败: {e}")

    driver.close()
    print("\n验证完成")
    return 0

if __name__ == "__main__":
    sys.exit(run())
